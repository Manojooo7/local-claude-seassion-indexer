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
  // Codex
  shell: Terminal,
  shell_command: Terminal,
  exec_command: Terminal,
  write_stdin: Terminal,
  apply_patch: FilePen,
  update_plan: ListTodo,
  web_search: Globe,
  view_image: FileText,
};

/** Icon for a Claude Code or Codex tool name; MCP and unknown tools get a wrench. */
export function toolIcon(name: string | null | undefined): LucideIcon {
  return (name && ICONS[name]) || Wrench;
}
