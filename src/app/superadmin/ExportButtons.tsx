'use client';

import { useState } from 'react';
import { FileSpreadsheet, FileText, Loader2 } from 'lucide-react';
import { errorMessage } from '@/lib/client-api';
import { loadIconDataUrl, slugify } from '@/lib/export-client';

export type ExportKind = 'organizations' | 'users';

type OrganizationExportRow = {
    id: string;
    name: string;
    slug: string;
    email: string;
    phone: string;
    country: string;
    city: string;
    active: boolean;
    verified: boolean;
    admins: string;
    userCount: number;
    competitionCount: number;
    createdAt: string;
};

type UserExportRow = {
    id: string;
    username: string;
    displayName: string;
    email: string;
    phone: string;
    role: string;
    active: boolean;
    organization: string;
    createdAt: string;
};

type ExportPayload<T> = {
    generatedAt: string;
    filterLabel: string;
    items: T[];
};

type PdfColumnStyles = Record<number, { cellWidth: number | 'auto' }>;

function formatDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

function formatDateTime(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return value;
    return date.toLocaleString('en-GB', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

function locationLabel(city: string, country: string): string {
    return [city, country].filter(Boolean).join(', ') || '—';
}

function exportFileName(kind: ExportKind, filterLabel: string, extension: 'xlsx' | 'pdf'): string {
    return `${kind}-${slugify(filterLabel || 'all').slice(0, 60)}.${extension}`;
}

async function saveExcel(
    rows: Record<string, string | number>[],
    widths: number[],
    sheetName: string,
    fileName: string,
) {
    const XLSX = await import('xlsx');
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet['!cols'] = widths.map((wch) => ({ wch }));
    const book = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(book, sheet, sheetName);
    XLSX.writeFile(book, fileName);
}

async function savePdf(options: {
    title: string;
    filterLabel: string;
    generatedAt: string;
    head: string[];
    body: string[][];
    columnStyles: PdfColumnStyles;
    fileName: string;
}) {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const icon = await loadIconDataUrl().catch(() => null);
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 32;

    const drawHeader = () => {
        if (icon) doc.addImage(icon, 'PNG', margin, 22, 28, 28);
        const textX = margin + (icon ? 36 : 0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(12);
        doc.setTextColor(15, 70, 65);
        doc.text('OpenMusabaqa · Superadmin', textX, 39);
        doc.setFontSize(17);
        doc.setTextColor(20, 30, 30);
        doc.text(options.title, margin, 78);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9);
        doc.setTextColor(90, 105, 105);
        doc.text(
            `${options.filterLabel} · ${options.body.length} record${options.body.length === 1 ? '' : 's'} · Generated ${formatDateTime(options.generatedAt)}`,
            margin,
            94,
        );
    };

    autoTable(doc, {
        startY: 108,
        head: [options.head],
        body: options.body,
        margin: { top: 108, left: margin, right: margin, bottom: 50 },
        styles: {
            font: 'helvetica',
            fontSize: 8,
            cellPadding: 5,
            overflow: 'linebreak',
            textColor: [45, 55, 55],
            lineColor: [230, 240, 238],
            lineWidth: 0.5,
        },
        headStyles: { fillColor: [13, 148, 136], textColor: 255, fontStyle: 'bold', fontSize: 8 },
        alternateRowStyles: { fillColor: [244, 251, 249] },
        columnStyles: options.columnStyles,
        willDrawPage: drawHeader,
    });

    const pageCount = doc.getNumberOfPages();
    for (let page = 1; page <= pageCount; page += 1) {
        doc.setPage(page);
        const height = doc.internal.pageSize.getHeight();
        doc.setDrawColor(210, 230, 226);
        doc.line(margin, height - 36, pageWidth - margin, height - 36);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.setTextColor(110, 120, 120);
        doc.text('OpenMusabaqa', margin, height - 22);
        doc.text(`Page ${page} of ${pageCount}`, pageWidth - margin, height - 22, { align: 'right' });
    }

    doc.save(options.fileName);
}

async function exportOrganizations(data: ExportPayload<OrganizationExportRow>, format: 'excel' | 'pdf') {
    const rows = data.items.map((organization) => ({
        Name: organization.name,
        Slug: organization.slug,
        Email: organization.email,
        Phone: organization.phone,
        Country: organization.country,
        City: organization.city,
        Status: organization.active ? 'Active' : 'Disabled',
        'Email verified': organization.verified ? 'Verified' : 'Pending',
        Admins: organization.admins || '—',
        Users: organization.userCount,
        Competitions: organization.competitionCount,
        Created: formatDate(organization.createdAt),
    }));

    if (format === 'excel') {
        await saveExcel(
            rows,
            [28, 22, 30, 18, 18, 16, 10, 15, 32, 8, 12, 14],
            'Organizations',
            exportFileName('organizations', data.filterLabel, 'xlsx'),
        );
        return;
    }

    await savePdf({
        title: 'Organizations',
        filterLabel: data.filterLabel,
        generatedAt: data.generatedAt,
        head: ['Organization', 'Email', 'Location', 'Status', 'Verified', 'Admins', 'Users', 'Comps', 'Created'],
        body: data.items.map((organization) => [
            organization.name,
            organization.email,
            locationLabel(organization.city, organization.country),
            organization.active ? 'Active' : 'Disabled',
            organization.verified ? 'Verified' : 'Pending',
            organization.admins || '—',
            String(organization.userCount),
            String(organization.competitionCount),
            formatDate(organization.createdAt),
        ]),
        columnStyles: {
            0: { cellWidth: 132 },
            1: { cellWidth: 150 },
            2: { cellWidth: 82 },
            3: { cellWidth: 50 },
            4: { cellWidth: 50 },
            5: { cellWidth: 136 },
            6: { cellWidth: 34 },
            7: { cellWidth: 50 },
            8: { cellWidth: 60 },
        },
        fileName: exportFileName('organizations', data.filterLabel, 'pdf'),
    });
}

async function exportUsers(data: ExportPayload<UserExportRow>, format: 'excel' | 'pdf') {
    const rows = data.items.map((user) => ({
        Username: user.username,
        'Display name': user.displayName,
        Email: user.email,
        Phone: user.phone,
        Role: user.role,
        Status: user.active ? 'Active' : 'Disabled',
        Organization: user.organization,
        Created: formatDate(user.createdAt),
    }));

    if (format === 'excel') {
        await saveExcel(
            rows,
            [22, 28, 30, 18, 14, 10, 28, 14],
            'Users',
            exportFileName('users', data.filterLabel, 'xlsx'),
        );
        return;
    }

    await savePdf({
        title: 'Users',
        filterLabel: data.filterLabel,
        generatedAt: data.generatedAt,
        head: ['Username', 'Display name', 'Email', 'Phone', 'Role', 'Status', 'Organization', 'Created'],
        body: data.items.map((user) => [
            user.username,
            user.displayName || '—',
            user.email || '—',
            user.phone || '—',
            user.role,
            user.active ? 'Active' : 'Disabled',
            user.organization || 'Platform',
            formatDate(user.createdAt),
        ]),
        columnStyles: {
            0: { cellWidth: 92 },
            1: { cellWidth: 112 },
            2: { cellWidth: 168 },
            3: { cellWidth: 108 },
            4: { cellWidth: 66 },
            5: { cellWidth: 54 },
            6: { cellWidth: 112 },
            7: { cellWidth: 60 },
        },
        fileName: exportFileName('users', data.filterLabel, 'pdf'),
    });
}

export default function ExportButtons({
    kind,
    query,
    onError,
}: {
    kind: ExportKind;
    query: string;
    onError: (message: string) => void;
}) {
    const [exporting, setExporting] = useState<'' | 'excel' | 'pdf'>('');

    const fetchRows = async (): Promise<ExportPayload<OrganizationExportRow> | ExportPayload<UserExportRow>> => {
        const res = await fetch(`/api/superadmin/${kind}/export${query ? `?${query}` : ''}`, {
            credentials: 'same-origin',
        });
        const payload = await res.json();
        if (!res.ok) throw new Error(payload.error || `Unable to export ${kind}`);
        return payload;
    };

    const runExport = async (format: 'excel' | 'pdf') => {
        setExporting(format);
        onError('');
        try {
            const payload = await fetchRows();
            if (payload.items.length === 0) {
                onError(`No ${kind} match this export.`);
                return;
            }
            if (kind === 'organizations') {
                await exportOrganizations(payload as ExportPayload<OrganizationExportRow>, format);
            } else {
                await exportUsers(payload as ExportPayload<UserExportRow>, format);
            }
        } catch (err) {
            onError(errorMessage(err));
        } finally {
            setExporting('');
        }
    };

    const buttonClass =
        'flex items-center gap-1.5 rounded-lg border border-gold-500/30 px-3 py-2 text-xs font-semibold text-gold-300 hover:bg-gold-500/10 disabled:opacity-40';

    return (
        <>
            <button
                type="button"
                onClick={() => void runExport('excel')}
                disabled={exporting !== ''}
                className={buttonClass}
                title={`Export filtered ${kind} to Excel`}
            >
                {exporting === 'excel' ? <Loader2 size={14} className="animate-spin" /> : <FileSpreadsheet size={14} />} Excel
            </button>
            <button
                type="button"
                onClick={() => void runExport('pdf')}
                disabled={exporting !== ''}
                className={buttonClass}
                title={`Export filtered ${kind} to PDF`}
            >
                {exporting === 'pdf' ? <Loader2 size={14} className="animate-spin" /> : <FileText size={14} />} PDF
            </button>
        </>
    );
}
