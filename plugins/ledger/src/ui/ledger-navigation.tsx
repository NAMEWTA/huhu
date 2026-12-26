import {
  BarChart3,
  CalendarDays,
  Download,
  LayoutDashboard,
  List,
  Repeat2,
  Settings2,
  Target,
  Wallet,
} from "lucide-react";

export const ledgerSections = [
  { id: "overview", label: "总览", icon: <LayoutDashboard size={16} aria-hidden /> },
  { id: "records", label: "流水", icon: <List size={16} aria-hidden /> },
  { id: "accounts", label: "账户", icon: <Wallet size={16} aria-hidden /> },
  { id: "budgets", label: "预算", icon: <Target size={16} aria-hidden /> },
  { id: "recurring", label: "固定收支与贷款", icon: <Repeat2 size={16} aria-hidden /> },
  { id: "calendar", label: "日历", icon: <CalendarDays size={16} aria-hidden /> },
  { id: "reports", label: "报表", icon: <BarChart3 size={16} aria-hidden /> },
  { id: "books", label: "账本设置", icon: <Settings2 size={16} aria-hidden /> },
  { id: "backups", label: "导入与恢复", icon: <Download size={16} aria-hidden /> },
];

export interface QuickEntry {
  subscribe(listener: () => void): () => void;
  get(): boolean;
  set(pending: boolean): void;
}
