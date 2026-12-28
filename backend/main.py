from fastapi import FastAPI,UploadFile,HTTPException
from pydantic import BaseModel, ValidationError
#from fastapi import File
from pypdf import PdfReader
from dotenv import load_dotenv
load_dotenv()
import os
from  langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.prompts import   PromptTemplate
import json
import sqlite3
app=FastAPI()

from fastapi.middleware.cors import CORSMiddleware

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


llm=ChatGoogleGenerativeAI(
    model="gemini-2.5-flash",
    api_key=os.getenv("GEMINI_API_KEY"),
    model_kwargs={"response_mime_type": "application/json"}

)

class InvoiceData(BaseModel):
        invoice_number: str | None = None
        invoice_date: str | None = None
        customer_name: str | None = None
        total_amount: float | None = None




def init_db():
        conn = sqlite3.connect("invoices.db")
        cursor = conn.cursor()
        cursor.execute('''
                CREATE TABLE IF NOT EXISTS invoices (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    invoice_number TEXT,
                    invoice_date TEXT,
                    customer_name TEXT,
                    total_amount REAL
                )
        ''')
        conn.commit()
        conn.close()

init_db()

def save_invoice(invoice):
        conn = sqlite3.connect("invoices.db")
        cursor = conn.cursor()
        cursor.execute('''
        INSERT INTO invoices
        (invoice_number, invoice_date, customer_name, total_amount)
        VALUES (?, ?, ?, ?)
        ''',
        (
                invoice.invoice_number,
                invoice.invoice_date,
                invoice.customer_name,
                invoice.total_amount
                )
        )
        conn.commit()
        conn.close()






@app.post("/upload_invoice")
def upload_invoice(file:UploadFile):
    if file.content_type!="application/pdf":
                raise HTTPException(
                    status_code=400,
                    detail="File not as pdf"
                )
    reader=PdfReader(file.file)
    extraction="\n".join(page.extract_text() or "" for page in reader.pages)
    if not extraction.strip():
             raise HTTPException(
                     status_code=400, 
                     detail="No readable text found in the PDF. It may be blank or a scanned image."
                     )
    print(extraction)

    invoice_prompt=PromptTemplate(
            input_variables=["extraction"],
            template='''
            You are helpfull ai assistant your work to extract data from invoice pdf thne give
            Example=
            "invoice_number": "INV-101",
            "invoice_date": "2026-12-25",
            "customer_name": "ABC Company",
            "total_amount": 5000,

            Instruction:
            - Return valid JSON only.
            - Use null if information is missing.
            - Never invent information.


            extraction:
            {extraction}

            '''
    )

    formatted=invoice_prompt.format(
            extraction=extraction
    )

    
    #response_mini_type="application/json"
    #print("GEMINI RESPONSE:", response.content)
    try:  
           
           response=llm.invoke(formatted)
           a=response.content[0]["text"]
           data=json.loads(a)
           validated_invoice = InvoiceData.model_validate(data)
           save_invoice(validated_invoice)
           invoice_dict = validated_invoice.model_dump()

           return {"Filename ":file.filename,
                   "message":"File uploaded succesfull",
                   #"GEMINI RESPONSE:": response.content,
                    "data":invoice_dict
                   }

    except json.JSONDecodeError:
           raise HTTPException(status_code=502, detail="Gemini returned invalid JSON")

    
    except ValidationError:
           raise HTTPException(status_code=502, detail="Gemini returned invalid invoice data")
    except Exception:
            raise HTTPException(status_code=502, detail="Gemini service is currently unavailable")
    

@app.get("/invoices")
def get_all_invoices():
        invoices = []
        conn = sqlite3.connect("invoices.db")
        cursor = conn.cursor()
        cursor.execute("SELECT * FROM invoices")
        column_names = [column[0] for column in cursor.description]
        records = cursor.fetchall()
        for row in records:
                invoice = dict(zip(column_names, row))
                invoices.append(invoice)
        conn.close()

        return invoices

@app.get("/invoices/{invoice_id}")
def get_invoice(invoice_id: int):
        conn = sqlite3.connect("invoices.db")
        cursor = conn.cursor()
        cursor.execute(
                "SELECT * FROM invoices WHERE id = ?",(invoice_id,))
        column_names = [column[0] for column in cursor.description]
        records = cursor.fetchone()
        if records is None:
                raise HTTPException(status_code=404, detail="Invoice not found")
        invoice = dict(zip(column_names, records))

        conn.close()
        return invoice



@app.delete("/delete/{invoice_id}")
def delete_invoice(invoice_id: int):
        conn = sqlite3.connect("invoices.db")
        cursor = conn.cursor()
        cursor.execute(
                "DELETE FROM invoices WHERE id = ?",(invoice_id,))
        records = cursor.rowcount
        conn.commit()
        conn.close()
        if records == 0:
                raise HTTPException(status_code=404, detail="Invoice not found")
        
        return "data delete"