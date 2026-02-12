import { useCallback, useEffect } from 'react';

interface UseGridHotkeysOptions<T> {
  data: T[];
  selectedIndex: number;
  onUpdateRow: (index: number, field: string, value: any) => void;
  editableFields: string[];
  activeField?: string;
}

export function useGridHotkeys<T extends Record<string, any>>({
  data,
  selectedIndex,
  onUpdateRow,
  editableFields,
  activeField,
}: UseGridHotkeysOptions<T>) {
  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (!activeField || !editableFields.includes(activeField)) return;

    // F10: Copy value from row above
    if (e.key === 'F10' && selectedIndex > 0) {
      e.preventDefault();
      const valueAbove = data[selectedIndex - 1]?.[activeField];
      if (valueAbove !== undefined) {
        onUpdateRow(selectedIndex, activeField, valueAbove);
      }
    }

    // F11: Fill current cell value to all rows below
    if (e.key === 'F11' && selectedIndex < data.length - 1) {
      e.preventDefault();
      const currentValue = data[selectedIndex]?.[activeField];
      if (currentValue !== undefined) {
        for (let i = selectedIndex + 1; i < data.length; i++) {
          onUpdateRow(i, activeField, currentValue);
        }
      }
    }
  }, [data, selectedIndex, onUpdateRow, editableFields, activeField]);

  useEffect(() => {
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [handleKeyDown]);
}
