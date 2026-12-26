import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const CustomerPagination = ({
  fromIndex,
  toIndex,
  totalCount,
  limitNumber,
  pageNumber,
  totalPages,
  pageNumbers,
  onLimitChange,
  onPageChange,
}) => (
  <div className="pagination-container" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '6px 2px', gap: '12px', flexWrap: 'wrap' }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
      <div style={{ fontSize: '12.5px', color: 'var(--text-muted)' }}>
        Showing <strong>{fromIndex}</strong> to <strong>{toIndex}</strong> of <strong>{totalCount}</strong> customer records
      </div>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#64748B', fontWeight: '600' }}>
        <span>Rows:</span>
        <select
          aria-label="Rows per page"
          value={limitNumber}
          onChange={(e) => onLimitChange(Number(e.target.value))}
          style={{
            border: '1px solid var(--border-default)',
            borderRadius: '6px',
            padding: '3px 6px',
            fontSize: '12px',
            fontWeight: '700',
            color: '#334155',
            background: '#FFFFFF',
            cursor: 'pointer',
          }}
        >
          {[10, 25, 50].map((sz) => (
            <option key={sz} value={sz}>{sz}</option>
          ))}
        </select>
      </label>
    </div>

    <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
      <button
        type="button"
        aria-label="Previous page"
        onClick={() => onPageChange(Math.max(1, pageNumber - 1))}
        disabled={pageNumber <= 1}
        style={{
          width: '30px',
          height: '30px',
          borderRadius: '8px',
          border: '1px solid var(--border-default)',
          background: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: pageNumber <= 1 ? 'not-allowed' : 'pointer',
          color: pageNumber <= 1 ? 'var(--text-light)' : 'var(--text-secondary)',
        }}
      >
        <ChevronLeft size={13} />
      </button>

      {pageNumbers.map((p) => (
        <button
          type="button"
          key={p}
          aria-label={`Page ${p}`}
          aria-current={pageNumber === p ? 'page' : undefined}
          onClick={() => onPageChange(p)}
          style={{
            width: '30px',
            height: '30px',
            borderRadius: '8px',
            border: pageNumber === p ? 'none' : '1px solid var(--border-default)',
            background: pageNumber === p ? 'var(--primary-600)' : '#FFFFFF',
            color: pageNumber === p ? '#FFFFFF' : 'var(--text-secondary)',
            fontWeight: pageNumber === p ? '700' : '500',
            fontSize: '12.5px',
            cursor: 'pointer',
          }}
        >
          {p}
        </button>
      ))}

      {totalPages > 5 && (
        <>
          <span style={{ fontSize: '12px', color: 'var(--text-light)', padding: '0 2px' }}>...</span>
          <button
            type="button"
            aria-label={`Page ${totalPages}`}
            aria-current={pageNumber === totalPages ? 'page' : undefined}
            onClick={() => onPageChange(totalPages)}
            style={{
              minWidth: '30px',
              height: '30px',
              padding: '0 6px',
              borderRadius: '8px',
              border: pageNumber === totalPages ? 'none' : '1px solid var(--border-default)',
              background: pageNumber === totalPages ? 'var(--primary-600)' : '#FFFFFF',
              color: pageNumber === totalPages ? '#FFFFFF' : 'var(--text-secondary)',
              fontWeight: pageNumber === totalPages ? '700' : '500',
              fontSize: '12.5px',
              cursor: 'pointer',
            }}
          >
            {totalPages}
          </button>
        </>
      )}

      <button
        type="button"
        aria-label="Next page"
        onClick={() => onPageChange(Math.min(totalPages, pageNumber + 1))}
        disabled={pageNumber >= totalPages}
        style={{
          width: '30px',
          height: '30px',
          borderRadius: '8px',
          border: '1px solid var(--border-default)',
          background: '#FFFFFF',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: pageNumber >= totalPages ? 'not-allowed' : 'pointer',
          color: pageNumber >= totalPages ? 'var(--text-light)' : 'var(--text-secondary)',
        }}
      >
        <ChevronRight size={13} />
      </button>
    </div>
  </div>
);
