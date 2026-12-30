import { useEffect, useState } from 'react';
import styles from './purchase-page.module.css';

export function useRegisterPages(rows: readonly unknown[]) {
    const [page, setPage] = useState(1);
    const [size, setSize] = useState(20);
    useEffect(() => setPage(1), [rows]);
    const total = rows.length;
    const pages = Math.max(1, Math.ceil(total / size));
    const current = Math.min(page, pages);
    const start = (current - 1) * size;
    return { current, pages, size, total, start, end: Math.min(start + size, total), setPage, setSize };
}

export function RegisterPager({ pager, label }: { pager: ReturnType<typeof useRegisterPages>; label: string }) {
    const { current, pages, size, total, start, end, setPage, setSize } = pager;
    const first = Math.max(1, Math.min(current - 2, pages - 4));
    return <nav aria-label={label + ' pages'} className={styles.pagination}>
        <span aria-live="polite">Showing {start + 1}–{end} of {total} {label}</span>
        <label>Rows per page <select value={size} onChange={e => { setSize(Number(e.target.value)); setPage(1); }}>
            {[10,20,50,100].map(n => <option key={n}>{n}</option>)}
        </select></label>
        <div className="flex gap-1 flex-wrap">
            <button type="button" disabled={current === 1} onClick={() => setPage(current - 1)}>Previous</button>
            {Array.from({length: Math.min(5, pages)}, (_, i) => first + i).map(n =>
                <button type="button" key={n} aria-current={current === n ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>)}
            <button type="button" disabled={current === pages} onClick={() => setPage(current + 1)}>Next</button>
        </div>
    </nav>;
}
