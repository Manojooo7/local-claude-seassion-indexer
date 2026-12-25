import {
  Bot,
  FilePen,
  FileSearch,
  FileText,
  Globe,
  ListTodo,
  NotebookPen,
  Search,
  Terminal,
  Wrench,
  type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  Bash: Terminal,
  BashOutput: Terminal,
  Read: FileText,
  Edit: FilePen,
  MultiEdit: FilePen,
  Write: FilePen,
  NotebookEdit: NotebookPen,
  Grep: Search,
  Glob: FileSearch,
  WebFetch: Globe,
  WebSearch: Globe,
  Task: Bot,
  Agent: Bot,
  TodoWrite: ListTodo,
};

/** Icon for a Claude Code tool name; MCP and unknown tools get a wrench. */
export function toolIcon(name: string | null | undefined): LucideIcon {
  return (name && ICONS[name]) || Wrench;
}
