/**
 * Icon adapter: Tauminus chrome uses Phosphor (regular weight) instead of lucide.
 * Every consumer keeps importing the old lucide-style names from this module, so the
 * swap is one import line per file and the mapping lives in exactly one place.
 * `weight` is the Phosphor axis: attention/status icons pass weight="bold" or "fill".
 */
import {
  PencilSimple as Pencil,
  FolderPlus,
  DotsThreeVertical as DotsVertical,
  ArrowClockwise as RotateCw,
  ArrowCounterClockwise as RotateCcw,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowsClockwise as RefreshCw,
  ArrowsIn as ChevronsDownUp,
  ArrowsInLineVertical as FoldVertical,
  ArrowsOutLineVertical as UnfoldVertical,
  ArrowsIn as Minimize2,
  ArrowsLeftRight as ArrowRightLeft,
  ArrowsOut as ChevronsUpDown,
  ArrowsOut as Maximize2,
  ArrowUUpLeft as Undo2,
  ArrowUp,
  ArrowUpRight,
  ArrowLineLeft as ArrowLeftToLine,
  ArrowLineRight as ArrowRightToLine,
  ColumnsPlusRight,
  Equals,
  FloppyDisk as Save,
  PushPinSlash as PinOff,
  RowsPlusBottom,
  SelectionInverse,
  SquareSplitHorizontal,
  SquareSplitVertical,
  Tag,
  Textbox,
  XSquare as SquareX,
  Asterisk,
  BatteryMedium,
  CaretDown as ChevronDown,
  CaretLeft as ChevronLeft,
  CaretRight as ChevronRight,
  CellSignalMedium as Signal,
  ChatCircleDots as MessageSquareDot,
  Check,
  CheckCircle as CircleCheck,
  CircleDashed,
  ClockCounterClockwise as History,
  Code,
  Columns as Columns2,
  Copy,
  Crosshair as LocateFixed,
  Cursor as MousePointer2,
  Database,
  DeviceMobile as Smartphone,
  DotOutline as CircleDot,
  DotsSixVertical as Grip,
  DotsThree as Ellipsis,
  DotsThree as MoreHorizontal,
  Download,
  Eye,
  EyeSlash as EyeOff,
  Feather,
  File,
  FileCode,
  FileCode as FileCode2,
  FileCode as FileCog,
  FileCode as FileJson,
  FileText,
  FileZip as FileArchive,
  Flask as FlaskConical,
  Folder,
  FolderOpen,
  FolderStar as FolderSync,
  Gear,
  GitDiff as FileDiff,
  GitBranch,
  GitCommit as GitCommitHorizontal,
  GitPullRequest,
  Globe,
  Hand,
  HardDrives as Server,
  Hexagon,
  House as Home,
  Info,
  Key,
  Key as FileKey2,
  Key as KeyRound,
  Keyboard,
  Laptop,
  Laptop as Laptop2,
  Layout as LayoutTemplate,
  MagnifyingGlassPlus as ScanSearch,
  Prohibit as Ban,
  Layout as PanelsTopLeft,
  Link as Link2,
  ListChecks,
  LockKey as LockKeyhole,
  LockKeyOpen as LockKeyholeOpen,
  MagnifyingGlass as Search,
  Minus,
  Monitor,
  Moon,
  Network,
  Notebook as NotebookText,
  Package as Boxes,
  Pause,
  PauseCircle as CirclePause,
  Pi,
  Play,
  Plug,
  Plus,
  Power,
  Prohibit as CircleSlash,
  PushPin as Pin,
  Question as CircleQuestionMark,
  Broadcast as Radio,
  Robot as Bot,
  Rows as Rows2,
  Scan,
  Scan as Radar,
  Scroll as ScrollText,
  ShareNetwork as Share2,
  ShieldWarning as ShieldAlert,
  SidebarSimple as PanelLeft,
  SidebarSimple as PanelLeftOpen,
  SidebarSimple as PanelRight,
  SlidersHorizontal as Settings2,
  Sparkle as Sparkles,
  Square,
  Stack as Layers,
  StopCircle as CircleStop,
  Sun,
  Terminal,
  TerminalWindow as SquareTerminal,
  TextT as TextCursorInput,
  Trash as Trash2,
  TreeStructure as FolderTree,
  UserMinus,
  Users,
  Warning as AlertTriangle,
  WarningCircle as CircleAlert,
  SealQuestion as CircleHelp,
  WifiSlash as WifiOff,
  Wrench,
  X,
  XCircle as CircleX,
  type Icon as LucideIcon,
} from "@phosphor-icons/react";

/** lucide `Terminal as TerminalIcon` alias, kept so call sites stay unchanged. */
const TerminalIcon = Terminal;

export {
  Pencil, FolderPlus,  AlertTriangle, ArrowDown, ArrowLeft, ArrowRight, ArrowRightLeft, ArrowUp, ArrowUpRight,
  Asterisk, Ban, BatteryMedium, Bot, Boxes, Check, ChevronDown, ChevronLeft, ChevronRight,
  ChevronsDownUp, ChevronsUpDown, CircleAlert, CircleHelp, CircleCheck, CircleDashed, CircleDot,
  CirclePause, CircleQuestionMark, CircleSlash, CircleStop, CircleX, Code, Columns2, Copy,
  Database, Download, Ellipsis, Eye, EyeOff, Feather, File, FileArchive, FileCode2, FileCog,
  FileJson, FileKey2, FileText, FlaskConical, FoldVertical, Folder, FolderOpen, FolderSync, FolderTree, UnfoldVertical, Gear, FileDiff, GitBranch,
  GitCommitHorizontal, GitPullRequest, Globe, Grip, Hand, Hexagon, History, Home, Info,
  Keyboard, KeyRound, Laptop, Laptop2, Layers, LayoutTemplate, Link2, ListChecks, LocateFixed,
  LockKeyhole, LockKeyholeOpen, Maximize2, MessageSquareDot, Minimize2, Minus, Monitor, Moon,
  MoreHorizontal, MousePointer2, Network, NotebookText, PanelLeft, PanelLeftOpen, PanelRight,
  PanelsTopLeft, Pause, Pi, Pin, Play, Plug, Plus, Power, Radar, Radio, RefreshCw, RotateCcw, RotateCw,
  Rows2, Scan, ScanSearch, ScrollText, Search, Server, Settings2, Share2, ShieldAlert, Signal, Smartphone,
  Sparkles, Square, SquareTerminal, Sun, Terminal, TerminalIcon, TextCursorInput, Trash2, Undo2,
  UserMinus, Users, WifiOff, Wrench, X, DotsVertical,
  ArrowLeftToLine, ArrowRightToLine, ColumnsPlusRight, Equals, PinOff, RowsPlusBottom, Save, SelectionInverse, SquareSplitHorizontal, SquareSplitVertical, SquareX, Tag, Textbox,
};
export type { LucideIcon };

/* ---------- Vendor marks (trademarks of their owners, see brand.ts) ---------- */
import type { CSSProperties } from "react";
import { AGENT_MARKS, type Mark } from "./brand";
/** A vendor mark. Colour marks load as an image; single-colour marks paint through a mask so they follow the theme. */
export function BrandMark({ mark, className }: { mark: Mark; className?: string }) {
  const cls = ["td-mark", className].filter(Boolean).join(" ");
  if (!mark.mono) return <img src={mark.src} alt="" aria-hidden draggable={false} className={cls} data-mark={mark.label} />;
  const style = { "--mark": `url(${mark.src})`, "--mark-c": mark.color ?? "currentColor", "--mark-dark": mark.dark ?? mark.color ?? "currentColor" } as CSSProperties;
  return <span aria-hidden className={`${cls} td-mark-mono`} style={style} data-mark={mark.label} />;
}
/** One source for every agent icon: the vendor's mark when there is one, else the plain terminal icon. */
export function AgentIcon({ agent, className = "td-agent-ico" }: { agent: string; className?: string }) {
  const mark = AGENT_MARKS[agent];
  if (!mark) return <Terminal aria-hidden className={className} />;
  return <BrandMark mark={mark} className={className} />;
}
const cache = new Map<string, LucideIcon>();
/** Same mark as a component, for lists that take an icon component (palette commands). */
export function agentIconFor(agent: string): LucideIcon {
  let c = cache.get(agent);
  if (!c) { const C = () => <AgentIcon agent={agent} className="" />; c = C as unknown as LucideIcon; cache.set(agent, c); }
  return c;
}
