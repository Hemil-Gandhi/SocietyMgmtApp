import { jsPDF } from "jspdf";
import { amountInWordsINR, formatDate } from "./format";

// PDF-safe INR formatter: jsPDF's built-in Helvetica font does not include
// the ₹ glyph and renders it as a stray "¹" superscript. Use "Rs." instead.
function formatINRPdf(amount: number): string {
  const n = Number(amount ?? 0);
  const sign = n < 0 ? "-" : "";
  const abs = Math.abs(n);
  const [intPart, decPart] = abs.toFixed(2).split(".");
  const lastThree = intPart.slice(-3);
  const otherNumbers = intPart.slice(0, -3);
  const formatted = otherNumbers.length > 0
    ? otherNumbers.replace(/\B(?=(\d{2})+(?!\d))/g, ",") + "," + lastThree
    : lastThree;
  const dec = decPart === "00" ? "" : "." + decPart;
  return `${sign}Rs. ${formatted}${dec}`;
}

export interface ReceiptData {
  societyName: string;
  societyAddress?: string | null;
  registrationNo?: string | null;
  receiptNo: string;
  date: string;
  memberName: string;
  flatNo: string;
  wing?: string | null;
  paymentType: string;
  period?: string | null;
  amount: number;
  paymentMode?: string | null;
  notes?: string | null;
}

export function generateReceiptPDF(r: ReceiptData): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a5", orientation: "landscape" });
  const W = doc.internal.pageSize.getWidth();
  const H = doc.internal.pageSize.getHeight();

  // Header band
  doc.setFillColor(30, 58, 95);
  doc.rect(0, 0, W, 70, "F");
  doc.setTextColor(255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(r.societyName, W / 2, 28, { align: "center" });
  if (r.societyAddress) {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(r.societyAddress, W / 2, 44, { align: "center" });
  }
  if (r.registrationNo) {
    doc.setFontSize(8);
    doc.text(`Reg. No: ${r.registrationNo}`, W / 2, 58, { align: "center" });
  }

  doc.setTextColor(30, 58, 95);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(14);
  doc.text("PAYMENT RECEIPT", W / 2, 92, { align: "center" });

  // Watermark "PAID"
  doc.saveGraphicsState();
  // @ts-expect-error - jspdf typings
  doc.setGState(new doc.GState({ opacity: 0.08 }));
  doc.setTextColor(22, 163, 74);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(110);
  doc.text("PAID", W / 2, H / 2 + 30, { align: "center", angle: 20 });
  doc.restoreGraphicsState();

  // Body table
  doc.setTextColor(20);
  doc.setFontSize(10);
  doc.setFont("helvetica", "normal");

  const rows: [string, string][] = [
    ["Receipt No", r.receiptNo],
    ["Date", formatDate(r.date)],
    ["Received From", r.memberName],
    ["Flat No", `${r.wing ? r.wing + "-" : ""}${r.flatNo}`],
    ["Payment For", r.paymentType],
    ["Period", r.period || "-"],
    ["Payment Mode", r.paymentMode || "-"],
  ];

  let y = 110;
  const labelX = 40;
  const valueX = 170;
  rows.forEach(([k, v]) => {
    doc.setFont("helvetica", "bold");
    doc.text(k, labelX, y);
    doc.setFont("helvetica", "normal");
    doc.text(String(v), valueX, y);
    y += 18;
  });

  // Amount box
  doc.setDrawColor(30, 58, 95);
  doc.setLineWidth(1);
  doc.rect(W - 180, 110, 140, 50);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("AMOUNT", W - 110, 126, { align: "center" });
  doc.setFontSize(18);
  doc.setTextColor(22, 163, 74);
  doc.text(formatINRPdf(r.amount), W - 110, 150, { align: "center" });
  doc.setTextColor(20);

  // Amount in words
  doc.setFont("helvetica", "italic");
  doc.setFontSize(9);
  doc.text("Amount in words: " + amountInWordsINR(r.amount), 40, y + 8);

  if (r.notes) {
    doc.setFont("helvetica", "normal");
    doc.text("Notes: " + r.notes, 40, y + 24);
  }

  // Footer
  doc.setDrawColor(200);
  doc.line(40, H - 60, 200, H - 60);
  doc.setFontSize(9);
  doc.text("Receiver Signature", 70, H - 48);

  doc.line(W - 200, H - 60, W - 40, H - 60);
  doc.text("Authorized Signatory", W - 160, H - 48);

  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text("Thank you for your timely payment.", W / 2, H - 20, { align: "center" });

  return doc;
}

export function downloadReceiptPDF(r: ReceiptData) {
  const doc = generateReceiptPDF(r);
  doc.save(`Receipt-${r.receiptNo}.pdf`);
}

export function receiptShareText(r: ReceiptData): string {
  return `*${r.societyName}*%0A%0AReceipt No: ${r.receiptNo}%0ADate: ${formatDate(r.date)}%0AName: ${r.memberName}%0AFlat: ${r.wing ? r.wing + "-" : ""}${r.flatNo}%0APayment For: ${r.paymentType}${r.period ? "%0APeriod: " + r.period : ""}%0AAmount: ₹${r.amount.toLocaleString("en-IN")}%0AMode: ${r.paymentMode || "-"}%0A%0AThank you!`;
}
