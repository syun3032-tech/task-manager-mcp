import {
  collection,
  query,
  where,
  orderBy,
  onSnapshot,
} from "firebase/firestore";
import { db } from "./firebase";

export interface Report {
  id: string;
  title: string;
  content: string;
  category: string;
  date: string;
  createdAt: string;
}

export function subscribeReports(date: string, callback: (reports: Report[]) => void) {
  const q = query(
    collection(db, "reports"),
    where("date", "==", date),
    orderBy("createdAt", "desc")
  );
  return onSnapshot(q, (snapshot) => {
    const reports: Report[] = [];
    snapshot.forEach((d) => {
      reports.push({ id: d.id, ...d.data() } as Report);
    });
    callback(reports);
  });
}
