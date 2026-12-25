import examRaw from "./exam.json";
import sampleRaw from "./sample.json";
import { normalizeBank, type Bank, type RawBank } from "./schema";

/** Real exam bank and the open practice bank. Sample ids are shifted by 10000 so ids never collide. */
export const examBank: Bank = normalizeBank(examRaw as unknown as RawBank);
export const sampleBank: Bank = normalizeBank(sampleRaw as unknown as RawBank, 10000);

export const bankFor = (kind: "exam" | "sample"): Bank => (kind === "sample" ? sampleBank : examBank);

const allQ = [...examBank.questions, ...sampleBank.questions];
const allP = [...examBank.problems, ...sampleBank.problems];
export const questionById = new Map(allQ.map((q) => [q.id, q]));
export const problemById = new Map(allP.map((p) => [p.id, p]));
