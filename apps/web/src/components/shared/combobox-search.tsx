'use client';

import { useState, useEffect } from 'react';
import { ChevronsUpDown, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import {
  Popover, PopoverContent, PopoverTrigger,
} from '@/components/ui/popover';
import {
  Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList,
} from '@/components/ui/command';

interface Option {
  value: string;
  label: string;
}

interface ComboboxSearchProps {
  placeholder: string;
  fetchFn: (search: string) => Promise<Option[]>;
  onChange: (value: string) => void;
  value?: string;
}

export function ComboboxSearch({ placeholder, fetchFn, onChange, value }: ComboboxSearchProps) {
  const [open, setOpen] = useState(false);
  const [options, setOptions] = useState<Option[]>([]);
  const [selectedLabel, setSelectedLabel] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  // Debounced server-side search
  useEffect(() => {
    if (!open) return;
    const timeout = setTimeout(() => {
      fetchFn(searchTerm).then(setOptions).catch(() => setOptions([]));
    }, 300);
    return () => clearTimeout(timeout);
  }, [open, searchTerm, fetchFn]);

  const handleSelect = (val: string) => {
    onChange(val);
    const opt = options.find((o) => o.value === val);
    setSelectedLabel(opt?.label || '');
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (o) setSearchTerm(''); }}>
      <PopoverTrigger asChild>
        <Button variant="outline" role="combobox" className="h-10 justify-between w-full text-sm font-normal">
          <span className="truncate">{selectedLabel || placeholder}</span>
          <ChevronsUpDown className="ml-2 h-3.5 w-3.5 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[300px] p-0">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={`Cari ${placeholder.toLowerCase()}...`}
            onValueChange={setSearchTerm}
          />
          <CommandList>
            <CommandEmpty>Tidak ditemukan</CommandEmpty>
            <CommandGroup>
              {options.map((opt) => (
                <CommandItem
                  key={opt.value}
                  value={opt.value}
                  onSelect={handleSelect}
                >
                  <Check
                    className={cn(
                      'mr-2 h-4 w-4',
                      value === opt.value ? 'opacity-100' : 'opacity-0'
                    )}
                  />
                  {opt.label}
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
