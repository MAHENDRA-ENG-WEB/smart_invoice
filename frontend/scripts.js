
const API_BASE = "http://127.0.0.1:8000";

const uploadForm = document.getElementById("uploadForm");
const invoiceFile = document.getElementById("invoiceFile");
const uploadMessage = document.getElementById("uploadMessage");
const uploadButton = document.getElementById("uploadButton");

invoiceFile.addEventListener("change", () => {
    document.getElementById("fileName").textContent =
        invoiceFile.files[0]?.name || "PDF files only";
});

uploadForm.addEventListener("submit", async (event) => {
    event.preventDefault();

    const file = invoiceFile.files[0];

    if (!file) {
        uploadMessage.textContent = "Please select a PDF first.";
        return;
    }

    if (file.type !== "application/pdf") {
        uploadMessage.textContent = "Only PDF files are supported.";
        return;
    }

    const formData = new FormData();
    formData.append("file", file);

    uploadButton.disabled = true;
    uploadButton.textContent = "Processing...";
    uploadMessage.textContent = "AI is extracting invoice details...";

    try {
        const response = await fetch(`${API_BASE}/upload_invoice`, {
            method: "POST",
            body: formData
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.detail || "Upload failed");
        }

        uploadMessage.textContent = "Invoice processed successfully!";

        const invoice = result.data || result.Giveme || result.invoice || result;
        showInvoiceDetails(invoice);

        await loadInvoices();
        uploadForm.reset();
        document.getElementById("fileName").textContent = "PDF files only";

    } catch (error) {
        uploadMessage.textContent = "Error: " + error.message;
    } finally {
        uploadButton.disabled = false;
        uploadButton.textContent = "Process Invoice →";
    }
});

function showInvoiceDetails(invoice) {
    const resultCard = document.getElementById("resultCard");
    const details = document.getElementById("resultDetails");

    details.replaceChildren();

    const fields = [
        ["Invoice Number", "invoice_number"],
        ["Invoice Date", "invoice_date"],
        ["Customer Name", "customer_name"],
        ["Total Amount", "total_amount"]
    ];

    fields.forEach(([label, key]) => {
        const item = document.createElement("div");
        item.className = "detail-item";

        const small = document.createElement("small");
        small.textContent = label;

        const strong = document.createElement("strong");
        strong.textContent = invoice[key] ?? "Not available";

        item.append(small, strong);
        details.appendChild(item);
    });

    resultCard.hidden = false;
}

async function loadInvoices() {
    const table = document.getElementById("invoiceTable");
    const tableMessage = document.getElementById("tableMessage");

    try {
        const response = await fetch(`${API_BASE}/invoices`);

        if (!response.ok) {
            throw new Error("Could not load invoices");
        }

        const invoices = await response.json();

        document.getElementById("totalInvoices").textContent = invoices.length;

        const total = invoices.reduce(
            (sum, invoice) => sum + (Number(invoice.total_amount) || 0),
            0
        );

        document.getElementById("totalAmount").textContent =
            "₹" + total.toLocaleString("en-IN", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2
            });

        table.replaceChildren();

        if (invoices.length === 0) {
            table.innerHTML = '<tr><td colspan="6">No invoices found. Upload your first invoice!</td></tr>';
            return;
        }

        invoices.forEach(invoice => {
            const row = document.createElement("tr");

            const values = [
                invoice.id,
                invoice.invoice_number ?? "-",
                invoice.customer_name ?? "-",
                invoice.invoice_date ?? "-",
                invoice.total_amount == null ? "-" : "₹" + invoice.total_amount
            ];

            values.forEach(value => {
                const cell = document.createElement("td");
                cell.textContent = value;
                row.appendChild(cell);
            });

            const actionCell = document.createElement("td");

            const viewButton = document.createElement("button");
            viewButton.className = "action-button secondary-button";
            viewButton.textContent = "View";
            viewButton.addEventListener("click", () => viewInvoice(invoice.id));

            const deleteButton = document.createElement("button");
            deleteButton.className = "action-button delete-button";
            deleteButton.textContent = "Delete";
            deleteButton.addEventListener("click", () => deleteInvoice(invoice.id));

            actionCell.append(viewButton, deleteButton);
            row.appendChild(actionCell);

            table.appendChild(row);
        });

        tableMessage.textContent = "";

    } catch (error) {
        tableMessage.textContent = error.message;
        table.replaceChildren();
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 6;
        cell.textContent = "Unable to connect to backend. Check that FastAPI is running.";
        row.appendChild(cell);
        table.appendChild(row);
    }
}

async function viewInvoice(id) {
    try {
        const response = await fetch(`${API_BASE}/invoices/${id}`);
        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.detail || "Invoice not found");
        }

        showInvoiceDetails(result);
        document.getElementById("resultCard").scrollIntoView({
            behavior: "smooth"
        });

    } catch (error) {
        alert(error.message);
    }
}

async function deleteInvoice(id) {
    if (!confirm(`Are you sure you want to delete invoice ${id}?`)) {
        return;
    }

    try {
        const response = await fetch(`${API_BASE}/delete/${id}`, {
            method: "DELETE"
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.detail || "Delete failed");
        }

        alert("Invoice deleted successfully!");
        await loadInvoices();

    } catch (error) {
        alert(error.message);
    }
}

document.getElementById("refreshButton").addEventListener("click", loadInvoices);

// Load saved invoices when the page opens.
loadInvoices();
