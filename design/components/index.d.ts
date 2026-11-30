// jdanalytics component types — documentation for window.JDA.* (React 18)
import * as React from 'react';

export type Sport = 'hockey' | 'badminton';

export interface LogoProps {
  /** horizontal = Scout + 'jdanalytics' (default); stacked = Scout + two-line name; bird (alias: mark) = mascot only; monogram = the wordmark's ExtraBold j + d set tight, round volt dot; leafmark = leaf + eye on a tile; square = app icon tile; circle = volt favicon disc */
  variant?: 'horizontal' | 'stacked' | 'bird' | 'mark' | 'monogram' | 'leafmark' | 'square' | 'circle';
  /** monogram: omit for bare letters, or 'light' / 'dark' for the tiled version. leafmark: tile tone (default 'dark'). */
  tone?: 'light' | 'dark';
  /** Rendered height in px (default 32). Width follows the aspect ratio. */
  height?: number;
  /** Accessible name (default "jdanalytics"). */
  title?: string;
  className?: string;
}

export interface NavbarProps {
  links?: { label: string; href?: string }[];
  /** Label of the current link; gets the volt underline and aria-current. */
  active?: string;
  homeHref?: string;
  /** Right-aligned slot: sign-in button, season select, theme toggle. */
  right?: React.ReactNode;
}

export interface ButtonProps {
  /** primary = ink (light) / volt (dark); secondary = outlined; volt = the energetic call-to-action; ghost = text-only */
  variant?: 'primary' | 'secondary' | 'volt' | 'ghost';
  size?: 'sm' | 'md' | 'lg';
  icon?: React.ReactNode;
  disabled?: boolean;
  type?: 'button' | 'submit' | 'reset';
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  className?: string;
  children?: React.ReactNode;
}

export interface SegmentedControlProps {
  options: { value: string; label: string }[];
  /** Controlled value; omit and use defaultValue for uncontrolled. */
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  /** Accessible group name, e.g. "View". */
  label?: string;
}

export interface SearchInputProps {
  placeholder?: string;
  value?: string;
  defaultValue?: string;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  label?: string;
}

export interface SelectProps {
  label?: string;
  options: (string | { value: string; label: string })[];
  value?: string;
  defaultValue?: string;
  onChange?: (e: React.ChangeEvent<HTMLSelectElement>) => void;
}

export interface SportBadgeProps {
  sport: Sport;
  /** Override the default label ("Hockey", "Badminton"). */
  children?: React.ReactNode;
}

export interface StatTileProps {
  /** Short stat name, rendered as an overline (capitals). */
  label: string;
  value: React.ReactNode;
  unit?: string;
  /** Number → signed and coloured by direction; string → shown as-is (set deltaDirection). */
  delta?: number | string;
  deltaDirection?: 'up' | 'down' | 'flat';
  /** Context for the delta, e.g. "vs last season". */
  deltaLabel?: string;
  /** Adds the volt top rule: the one stat the page is about. */
  highlight?: boolean;
}

export interface PlayerCardProps {
  name: string;
  position?: string;
  /** Team or country abbreviation, shown as a chip. */
  team?: string;
  sport?: Sport;
  /** Headshot URL; omitted → initials avatar. */
  headshot?: string;
  /** Exactly four stats read best (GP / G / A / PTS; M / W / WIN% / RNK). */
  stats?: { label: string; value: React.ReactNode }[];
  href?: string;
}

export interface DataTableColumn {
  key: string;
  label: string;
  /** Right-aligned, tabular figures. */
  numeric?: boolean;
  sortable?: boolean;
  /** Ink + semibold: the name column and the stat the table is sorted by. */
  strong?: boolean;
}

export interface DataTableProps {
  columns: DataTableColumn[];
  rows: Record<string, any>[];
  /** Show a leading # rank column (follows the current sort). */
  rank?: boolean;
  defaultSort?: { key: string; dir?: 'asc' | 'desc' };
  /** Wash one row in volt-soft, e.g. the player being viewed. */
  highlightKey?: { field: string; value: any };
  onRowClick?: (row: Record<string, any>) => void;
  /** Source / filter footnote under the table. */
  caption?: string;
}

export type ScoutState = 'default' | 'alert' | 'happy' | 'resting' | 'discovering' | 'informing' | 'analyzing' | 'tracking' | 'thinking' | 'surprised' | 'celebrating' | 'highlighting' | 'processing' | 'waiting' | 'confused'
  | 'hockey-stick' | 'hockey-referee' | 'hockey-goal'
  | 'badminton-racket' | 'badminton-smash' | 'badminton-net' | 'badminton-umpire' | 'badminton-birdie';

export interface ScoutProps {
  /** One of the 15 core states or 8 sport scenes (default 'default'). */
  state?: ScoutState;
  /** Rendered height in px (default 64); width follows the 108:66 canvas. */
  height?: number;
  /** Accessible name (default "Scout, <state>"). Pass "" when decorative. */
  title?: string;
  className?: string;
}

export declare const Logo: React.FC<LogoProps>;
export declare const Scout: React.FC<ScoutProps>;
export declare const Navbar: React.FC<NavbarProps>;
export declare const Button: React.FC<ButtonProps>;
export declare const SegmentedControl: React.FC<SegmentedControlProps>;
export declare const SearchInput: React.FC<SearchInputProps>;
export declare const Select: React.FC<SelectProps>;
export declare const SportBadge: React.FC<SportBadgeProps>;
export declare const StatTile: React.FC<StatTileProps>;
export declare const PlayerCard: React.FC<PlayerCardProps>;
export declare const DataTable: React.FC<DataTableProps>;
