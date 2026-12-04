/**
 * Octo's icons: Hugeicons (stroke rounded), exposed under the names the app
 * already uses so every screen draws from one library. One stroke weight
 * (1.75) everywhere; size and colour come from the caller and currentColor.
 */
import type { JSX, SVGProps } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  Add01Icon,
  AlertCircleIcon,
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight02Icon,
  ArrowRightDoubleIcon,
  ArrowUp01Icon,
  ArrowUpRight01Icon,
  AsteriskIcon,
  Attachment01Icon,
  BalanceScaleIcon,
  Cancel01Icon,
  BookOpen01Icon,
  BubbleChatIcon,
  Building03Icon,
  BulbIcon,
  CancelCircleIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  CommandIcon,
  CompassIcon,
  ComputerIcon,
  DashboardSpeed01Icon,
  DashedLineCircleIcon,
  Delete02Icon,
  Download01Icon,
  File01Icon,
  FileVerifiedIcon,
  FolderOpenIcon,
  GitCompareArrowsIcon,
  Globe02Icon,
  GridViewIcon,
  HelpCircleIcon,
  HierarchyIcon,
  HighlighterIcon,
  Link01Icon,
  LinkSquare02Icon,
  Loading03Icon,
  Menu01Icon,
  Message01Icon,
  MessageQuestionIcon,
  Mic01Icon,
  MicOff01Icon,
  Moon02Icon,
  MoreHorizontalIcon,
  PlayIcon,
  QuoteUpIcon,
  Radio02Icon,
  RefreshIcon,
  RoboticIcon,
  Search01Icon,
  SearchFocusIcon,
  SecurityCheckIcon,
  SentIcon,
  Settings02Icon,
  SidebarLeftIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  SquareIcon,
  SquareLock02Icon,
  SquareUnlock02Icon,
  Sun03Icon,
  Tag01Icon,
  Target02Icon,
  TaskDone01Icon,
  Telescope01Icon,
  Tick02Icon,
  Upload01Icon,
  UserCheck01Icon,
  UserGroupIcon,
  WorkHistoryIcon,
} from "@hugeicons/core-free-icons";

export type IconProps = Omit<SVGProps<SVGSVGElement>, "ref"> & {
  size?: number | string;
  strokeWidth?: number;
};
export type Icon = (props: IconProps) => JSX.Element;

const make = (icon: typeof Add01Icon): Icon =>
  function OctoIcon({
    size = 20,
    strokeWidth = 1.75,
    color = "currentColor",
    ...rest
  }: IconProps) {
    return (
      <HugeiconsIcon
        icon={icon}
        size={size}
        strokeWidth={strokeWidth}
        color={color}
        aria-hidden={rest["aria-label"] ? undefined : true}
        {...(rest as object)}
      />
    );
  };

export const AlertCircle = make(AlertCircleIcon);
export const ArrowRight = make(ArrowRight02Icon);
export const ArrowUpRight = make(ArrowUpRight01Icon);
export const Asterisk = make(AsteriskIcon);
export const BookOpen = make(BookOpen01Icon);
export const Bot = make(RoboticIcon);
export const Building2 = make(Building03Icon);
export const Check = make(Tick02Icon);
export const ChevronDown = make(ArrowDown01Icon);
export const ChevronLeft = make(ArrowLeft01Icon);
export const ChevronUp = make(ArrowUp01Icon);
export const ChevronsRight = make(ArrowRightDoubleIcon);
export const CircleAlert = make(AlertCircleIcon);
export const CircleCheck = make(CheckmarkCircle02Icon);
export const CircleDashed = make(DashedLineCircleIcon);
export const CircleHelp = make(HelpCircleIcon);
export const CircleX = make(CancelCircleIcon);
export const Clock3 = make(Clock01Icon);
export const Command = make(CommandIcon);
export const Compass = make(CompassIcon);
export const Download = make(Download01Icon);
export const ExternalLink = make(LinkSquare02Icon);
export const FileCheck2 = make(FileVerifiedIcon);
export const FileText = make(File01Icon);
export const FolderOpen = make(FolderOpenIcon);
export const Gauge = make(DashboardSpeed01Icon);
export const GitCompareArrows = make(GitCompareArrowsIcon);
export const Globe = make(Globe02Icon);
export const Globe2 = make(Globe02Icon);
export const Highlighter = make(HighlighterIcon);
export const History = make(WorkHistoryIcon);
export const LayoutGrid = make(GridViewIcon);
export const Lightbulb = make(BulbIcon);
export const Link2 = make(Link01Icon);
export const List = make(Menu01Icon);
export const ListChecks = make(TaskDone01Icon);
export const LoaderCircle = make(Loading03Icon);
export const Lock = make(SquareLock02Icon);
export const LockOpen = make(SquareUnlock02Icon);
export const MessageCircleQuestion = make(MessageQuestionIcon);
export const MessageSquare = make(Message01Icon);
export const MessageSquareQuote = make(QuoteUpIcon);
export const MessagesSquare = make(BubbleChatIcon);
export const Mic = make(Mic01Icon);
export const MicOff = make(MicOff01Icon);
export const Monitor = make(ComputerIcon);
export const Moon = make(Moon02Icon);
export const MoreHorizontal = make(MoreHorizontalIcon);
export const Network = make(HierarchyIcon);
export const PanelLeftClose = make(SidebarLeftIcon);
export const Paperclip = make(Attachment01Icon);
export const Play = make(PlayIcon);
export const Plus = make(Add01Icon);
export const Radio = make(Radio02Icon);
export const RefreshCw = make(RefreshIcon);
export const Scale = make(BalanceScaleIcon);
export const ScanSearch = make(SearchFocusIcon);
export const Search = make(Search01Icon);
export const Send = make(SentIcon);
export const Settings2 = make(Settings02Icon);
export const ShieldCheck = make(SecurityCheckIcon);
export const SlidersHorizontal = make(SlidersHorizontalIcon);
export const Sparkles = make(SparklesIcon);
export const Square = make(SquareIcon);
export const Sun = make(Sun03Icon);
export const Tags = make(Tag01Icon);
export const Target = make(Target02Icon);
export const Telescope = make(Telescope01Icon);
export const Trash2 = make(Delete02Icon);
export const Upload = make(Upload01Icon);
export const UserCheck = make(UserCheck01Icon);
export const Users = make(UserGroupIcon);
export const X = make(Cancel01Icon);
