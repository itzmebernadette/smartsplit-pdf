
const pdfFile = document.getElementById("pdfFile");
const fileInfo = document.getElementById("fileInfo");
const scanBtn = document.getElementById("scanBtn");
const status = document.getElementById("status");
const resultsPanel = document.getElementById("resultsPanel");
const resultsSummary = document.getElementById("resultsSummary");
const groupsList = document.getElementById("groupsList");
const downloadZipBtn = document.getElementById("downloadZipBtn");
const rescanBtn = document.getElementById("rescanBtn");
const progressTrack = document.getElementById("progressTrack");
const progressBar = document.getElementById("progressBar");
const dropzone = document.getElementById("dropzone");

const useOcr = document.getElementById("useOcr");

let sourceBytes = null;
let sourceName = "";
let totalPages = 0;
let detectedGroups = [];

// PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc =
  "https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js";

// ========================================
// STATUS
// ========================================

function setStatus(message, error = false) {
  status.textContent = message;
  status.style.color = error ? "#dc2626" : "";
}

function formatSize(bytes) {
  return (bytes / (1024 * 1024)).toFixed(2) + " MB";
}

function delay() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

// ========================================
// UPLOAD PDF
// ========================================

pdfFile.addEventListener("change", async function () {

  const file = this.files[0];

  if (!file) return;

  try {

    scanBtn.disabled = true;
    downloadZipBtn.disabled = true;

    resultsPanel.classList.add("hidden");

    detectedGroups = [];

    setStatus("Loading complete PDF...");

    sourceBytes = new Uint8Array(
      await file.arrayBuffer()
    );

    sourceName = file.name;

    const pdf = await PDFLib.PDFDocument.load(
      sourceBytes.slice()
    );

    totalPages = pdf.getPageCount();

    fileInfo.classList.remove("hidden");

    fileInfo.innerHTML = `
      <strong>${file.name}</strong><br>
      ${totalPages.toLocaleString()} pages
      · ${formatSize(file.size)}
    `;

    scanBtn.disabled = false;

    setStatus(
      `Successfully loaded ${totalPages} pages. Ready to analyze.`
    );

  } catch (error) {

    console.error(error);

    sourceBytes = null;
    totalPages = 0;

    scanBtn.disabled = true;

    setStatus(
      "Unable to read PDF: " + error.message,
      true
    );

  }

});

// ========================================
// DRAG AND DROP
// ========================================

dropzone.addEventListener("dragover", event => {
  event.preventDefault();
  dropzone.classList.add("dragover");
});

dropzone.addEventListener("dragleave", () => {
  dropzone.classList.remove("dragover");
});

dropzone.addEventListener("drop", event => {

  event.preventDefault();

  dropzone.classList.remove("dragover");

  const file = event.dataTransfer.files[0];

  if (file) {

    const transfer = new DataTransfer();

    transfer.items.add(file);

    pdfFile.files = transfer.files;

    pdfFile.dispatchEvent(new Event("change"));

  }

});

// ========================================
// EXTRACT TEXT USING PDF.JS
// ========================================

async function extractPageText(pdf, pageNumber) {

  const page = await pdf.getPage(pageNumber);

  const textContent = await page.getTextContent();

  return textContent.items
    .map(item => item.str)
    .join(" ");

}

// ========================================
// OCR SCANNED PAGE
// ========================================

async function readPageWithOCR(pdf, pageNumber, worker) {

  const page = await pdf.getPage(pageNumber);

  const viewport = page.getViewport({
    scale: 1.5
  });

  const canvas = document.createElement("canvas");

  const context = canvas.getContext("2d");

  canvas.width = viewport.width;
  canvas.height = viewport.height;

  await page.render({
    canvasContext: context,
    viewport: viewport
  }).promise;

  const result = await worker.recognize(canvas);

  canvas.width = 0;
  canvas.height = 0;

  return result.data.text || "";

}

// ========================================
// DETECT DOCUMENT START
// ========================================

function isNewDocument(text) {

  // Detect page-one indicators such as:
  // Page 1
  // Page 1 of 4
  // Page: 1
  // Page No. 1

  const normalized = text
    .replace(/\s+/g, " ")
    .trim();

  const patterns = [
    /\bpage\s*(?:no\.?\s*)?[:#-]?\s*1(?:\s*(?:of|\/)\s*\d+)?\b/i,
    /\bpage\s*number\s*[:#-]?\s*1\b/i
  ];

  return patterns.some(pattern =>
    pattern.test(normalized)
  );

}

// ========================================
// ANALYZE ENTIRE PDF
// AUTOMATIC DOCUMENT DETECTION
// ========================================

scanBtn.addEventListener("click", async () => {

  if (!sourceBytes || totalPages === 0) {
    setStatus("Please upload a PDF first.", true);
    return;
  }

  let worker = null;

  try {

    scanBtn.disabled = true;
    downloadZipBtn.disabled = true;

    resultsPanel.classList.remove("hidden");

    groupsList.innerHTML = "";

    detectedGroups = [];

    progressTrack.classList.remove("hidden");
    progressBar.style.width = "0%";

    setStatus("Preparing document detection...");

    // Load original PDF using PDF.js.
    const loadingTask = pdfjsLib.getDocument({
      data: sourceBytes.slice()
    });

    const pdf = await loadingTask.promise;

    // First page is always the start of the first document.
    const documentStarts = [1];

    const ocrEnabled = useOcr.checked;

    if (ocrEnabled) {

      setStatus("Preparing OCR engine...");

      worker = await Tesseract.createWorker("eng");

    }

    // Inspect every page in the uploaded PDF.
    for (let pageNumber = 1;
         pageNumber <= totalPages;
         pageNumber++) {

      setStatus(
        `Analyzing page ${pageNumber} of ${totalPages}...`
      );

      let text = await extractPageText(
        pdf,
        pageNumber
      );

      // If page text has no page-one marker,
      // OCR it to check whether it is a scanned page.
      if (
        ocrEnabled &&
        !isNewDocument(text)
      ) {

        text = await readPageWithOCR(
          pdf,
          pageNumber,
          worker
        );

      }

      // Do not add the first page twice.
      if (
        pageNumber > 1 &&
        isNewDocument(text)
      ) {

        documentStarts.push(pageNumber);

      }

      progressBar.style.width =
        (pageNumber / totalPages * 100) + "%";

      await delay();

    }

    // Stop OCR after analysis.
    if (worker) {
      await worker.terminate();
      worker = null;
    }

    // Build groups using detected starting pages.
    detectedGroups = documentStarts.map(
      (startPage, index) => {

        const nextStart =
          documentStarts[index + 1];

        const endPage = nextStart
          ? nextStart - 1
          : totalPages;

        const number = index + 1;

        return {
          number,
          start: startPage,
          end: endPage,
          filename:
            `Document_${String(number).padStart(3, "0")}.pdf`
        };

      }
    );

    // Display results.
    groupsList.innerHTML = "";

    detectedGroups.forEach(group => {

      const item = document.createElement("div");

      item.className = "group-item";

      const pageCount =
        group.end - group.start + 1;

      item.textContent =
        `${group.filename} | Pages ${group.start}–${group.end} (${pageCount} pages)`;

      groupsList.appendChild(item);

    });

    const totalDocuments = detectedGroups.length;

    resultsSummary.textContent =
      `${totalPages.toLocaleString()} pages analyzed. ` +
      `${totalDocuments.toLocaleString()} document groups detected.`;

    if (totalDocuments === 1 && totalPages > 1) {

      setStatus(
        "Only one document start was detected. Check whether your PDFs contain a recognizable Page 1 marker.",
        true
      );

    } else {

      setStatus(
        `Detection complete! ${totalDocuments} documents found across ${totalPages} pages.`
      );

    }

    downloadZipBtn.disabled = false;

  } catch (error) {

    console.error(error);

    setStatus(
      "Analysis failed: " + error.message,
      true
    );

  } finally {

    if (worker) {
      await worker.terminate();
    }

    scanBtn.disabled = false;

  }

});

// ========================================
// DOWNLOAD ALL DETECTED DOCUMENTS
// ========================================

downloadZipBtn.addEventListener("click", async () => {

  if (!sourceBytes || detectedGroups.length === 0) {
    setStatus("Please analyze the PDF first.", true);
    return;
  }

  downloadZipBtn.disabled = true;
  scanBtn.disabled = true;

  try {

    setStatus("Loading original PDF...");

    const original = await PDFLib.PDFDocument.load(
      sourceBytes.slice()
    );

    const zip = new JSZip();

    const totalFiles = detectedGroups.length;

    // Process every detected document.
    for (let i = 0; i < totalFiles; i++) {

      const group = detectedGroups[i];

      setStatus(
        `Creating ${group.filename} (${i + 1} of ${totalFiles})...`
      );

      const output = await PDFLib.PDFDocument.create();

      const pageIndexes = [];

      for (
        let page = group.start - 1;
        page < group.end;
        page++
      ) {

        pageIndexes.push(page);

      }

      const copiedPages = await output.copyPages(
        original,
        pageIndexes
      );

      copiedPages.forEach(page => {
        output.addPage(page);
      });

      const pdfBytes = await output.save();

      zip.file(
        group.filename,
        pdfBytes
      );

      progressBar.style.width =
        ((i + 1) / totalFiles * 100) + "%";

      await delay();

    }

    // Generate ZIP.
    setStatus("All documents created. Building ZIP...");

    const blob = await zip.generateAsync(
      {
        type: "blob",
        compression: "DEFLATE",
        compressionOptions: {
          level: 3
        }
      },
      metadata => {

        setStatus(
          `Building ZIP: ${Math.round(metadata.percent)}%`
        );

      }
    );

    // Download.
    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    const originalName = sourceName
      .replace(/\.pdf$/i, "")
      .replace(/[^a-z0-9_-]/gi, "_");

    link.href = url;

    link.download =
      `${originalName}_Automatically_Split.zip`;

    document.body.appendChild(link);

    link.click();

    link.remove();

    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 60000);

    setStatus(
      `Success! All ${totalFiles} detected documents are included in your ZIP.`
    );

  } catch (error) {

    console.error(error);

    setStatus(
      "Download failed: " + error.message,
      true
    );

  } finally {

    downloadZipBtn.disabled = false;
    scanBtn.disabled = false;

  }

});

// ========================================
// START OVER
// ========================================

rescanBtn.addEventListener("click", () => {

  sourceBytes = null;
  sourceName = "";
  totalPages = 0;
  detectedGroups = [];

  pdfFile.value = "";

  fileInfo.classList.add("hidden");
  resultsPanel.classList.add("hidden");
  progressTrack.classList.add("hidden");

  groupsList.innerHTML = "";

  scanBtn.disabled = true;
  downloadZipBtn.disabled = true;

  progressBar.style.width = "0%";

  setStatus("Choose a PDF to begin.");

});
