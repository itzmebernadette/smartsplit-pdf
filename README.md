# SmartSplit PDF — Version 1.0

A browser-based PDF splitting prototype built with HTML, CSS and JavaScript.

## Features
- Upload a PDF.
- Extract selectable text from PDF pages using PDF.js.
- Group pages by person, company, reference, invoice or account number.
- Custom instruction parser for supported requests.
- Optional OCR for image-only pages using Tesseract.js.
- Review groups and rename output files.
- Assign pages that could not be detected.
- Download individual PDFs or all groups as a ZIP.
- PDF files are processed in the browser, not uploaded to a SmartSplit server.

## Run locally
1. Extract this folder.
2. Open the folder in Visual Studio Code.
3. Open `index.html` with Live Server, or serve the folder with a local static web server.
4. An internet connection is needed to load the libraries from their CDNs.

## Supported custom instruction examples
- Group by employee name.
- Separate by customer name.
- Split by invoice number.
- Group by company name.
- Separate by reference number.
- Group by account number.

The custom instruction parser maps these phrases to known field detectors. It is not a general AI language model and cannot infer arbitrary rules.

## Detection limitations
- Automatic detection relies on text labels such as "Employee name:", "Invoice number:", "Reference:", etc.
- PDF layouts vary. If a page does not contain a recognised label, it appears under "Pages needing review".
- If the same person's name appears in different formats, they may be treated as separate groups.
- Scanned PDFs require the OCR option. OCR can be slower and may misread text.
- Password-protected, damaged, unusually large, or complex PDFs may fail.
- This prototype groups every page that has the same detected value. It does not reliably infer document boundaries when identifiers are absent.

## Privacy and production readiness
PDF content is processed locally in the browser. The application loads PDF.js, pdf-lib, JSZip and Tesseract.js from third-party CDNs, so an internet connection is required. For production, pin and self-host dependencies, add file-size/resource limits, test extensively, and publish a clear privacy notice. Do not use confidential work documents for testing without permission.
