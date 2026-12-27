import type { FilingCategory } from '../types/filings';

export interface CategoryColorSpec {
  dot: string;
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  nodeBg: string;
  nodeBorder: string;
  iconText: string;
  activeBtn: string;
  accentHex: string;
}

/**
 * Shared purposeful category colour language across CompanyTimeline & FilingsRegister:
 * - Incorporation: Blue (#2563EB)
 * - Leadership (Director changes): Purple (#7C3AED)
 * - Financials (Financial filings): Green (#16A34A)
 * - Annual Return: Cyan (#0891B2)
 * - Capital & Shares: Teal (#0D9488)
 * - Debt & Charges: Orange / Coral (#EA580C / #F97316)
 * - Other: Slate Grey (#64748B)
 */
export const CATEGORY_COLORS: Record<FilingCategory, CategoryColorSpec> = {
  Incorporation: {
    dot: 'bg-[#2563EB]',
    badgeBg: 'bg-[#EFF6FF]',
    badgeText: 'text-[#1D4ED8]',
    badgeBorder: 'border-[#BFDBFE]',
    nodeBg: 'bg-[#EFF6FF]',
    nodeBorder: 'border-[#93C5FD]',
    iconText: 'text-[#2563EB]',
    activeBtn: 'bg-[#2563EB] text-white border-[#2563EB] shadow-[0_2px_8px_rgba(37,99,235,0.28)]',
    accentHex: '#2563EB',
  },
  Leadership: {
    dot: 'bg-[#7C3AED]',
    badgeBg: 'bg-[#F5F3FF]',
    badgeText: 'text-[#6D28D9]',
    badgeBorder: 'border-[#DDD6FE]',
    nodeBg: 'bg-[#F5F3FF]',
    nodeBorder: 'border-[#C4B5FD]',
    iconText: 'text-[#7C3AED]',
    activeBtn: 'bg-[#7C3AED] text-white border-[#7C3AED] shadow-[0_2px_8px_rgba(124,58,237,0.28)]',
    accentHex: '#7C3AED',
  },
  Financials: {
    dot: 'bg-[#16A34A]',
    badgeBg: 'bg-[#F0FDF4]',
    badgeText: 'text-[#15803D]',
    badgeBorder: 'border-[#BBF7D0]',
    nodeBg: 'bg-[#F0FDF4]',
    nodeBorder: 'border-[#86EFAC]',
    iconText: 'text-[#16A34A]',
    activeBtn: 'bg-[#16A34A] text-white border-[#16A34A] shadow-[0_2px_8px_rgba(22,163,74,0.28)]',
    accentHex: '#16A34A',
  },
  'Annual Return': {
    dot: 'bg-[#06B6D4]',
    badgeBg: 'bg-[#ECFEFF]',
    badgeText: 'text-[#0E7490]',
    badgeBorder: 'border-[#A5F3FC]',
    nodeBg: 'bg-[#ECFEFF]',
    nodeBorder: 'border-[#67E8F9]',
    iconText: 'text-[#0891B2]',
    activeBtn: 'bg-[#0891B2] text-white border-[#0891B2] shadow-[0_2px_8px_rgba(8,145,178,0.28)]',
    accentHex: '#06B6D4',
  },
  'Capital & Shares': {
    dot: 'bg-[#0D9488]',
    badgeBg: 'bg-[#F0FDFA]',
    badgeText: 'text-[#0F766E]',
    badgeBorder: 'border-[#99F6E4]',
    nodeBg: 'bg-[#F0FDFA]',
    nodeBorder: 'border-[#5EEAD4]',
    iconText: 'text-[#0D9488]',
    activeBtn: 'bg-[#0D9488] text-white border-[#0D9488] shadow-[0_2px_8px_rgba(13,148,136,0.28)]',
    accentHex: '#0D9488',
  },
  'Debt & Charges': {
    dot: 'bg-[#F97316]',
    badgeBg: 'bg-[#FFF7ED]',
    badgeText: 'text-[#C2410C]',
    badgeBorder: 'border-[#FED7AA]',
    nodeBg: 'bg-[#FFF7ED]',
    nodeBorder: 'border-[#FDBA74]',
    iconText: 'text-[#EA580C]',
    activeBtn: 'bg-[#EA580C] text-white border-[#EA580C] shadow-[0_2px_8px_rgba(234,88,12,0.28)]',
    accentHex: '#F97316',
  },
  Other: {
    dot: 'bg-[#64748B]',
    badgeBg: 'bg-[#F1F5F9]',
    badgeText: 'text-[#475569]',
    badgeBorder: 'border-[#CBD5E1]',
    nodeBg: 'bg-[#F8FAFC]',
    nodeBorder: 'border-[#CBD5E1]',
    iconText: 'text-[#64748B]',
    activeBtn: 'bg-[#334155] text-white border-[#334155] shadow-[0_2px_8px_rgba(51,65,85,0.25)]',
    accentHex: '#64748B',
  },
};

export function getCategoryColor(category: FilingCategory, title?: string): CategoryColorSpec {
  // Explicitly highlight registered office / address changes in Orange as specified
  if (title && /\b(office|address|registered office|relocat)/i.test(title)) {
    return CATEGORY_COLORS['Debt & Charges'];
  }
  return CATEGORY_COLORS[category] ?? CATEGORY_COLORS.Other;
}
