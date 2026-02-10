import React from 'react';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/helpers';
import { ComboboxSearch } from '../combobox-search';

const mockFetch = jest.fn().mockResolvedValue([
  { value: '1', label: 'Option A' },
  { value: '2', label: 'Option B' },
]);

describe('ComboboxSearch', () => {
  it('renders placeholder text', () => {
    renderWithProviders(
      <ComboboxSearch placeholder="Pilih pelanggan" fetchFn={mockFetch} onChange={jest.fn()} />
    );
    expect(screen.getByText('Pilih pelanggan')).toBeInTheDocument();
  });

  it('displays options from fetchFn result', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <ComboboxSearch placeholder="Pilih" fetchFn={mockFetch} onChange={jest.fn()} />
    );

    await user.click(screen.getByText('Pilih'));

    await waitFor(() => {
      expect(screen.getByText('Option A')).toBeInTheDocument();
      expect(screen.getByText('Option B')).toBeInTheDocument();
    });
  });

  it('calls onChange with selected value', async () => {
    const onChange = jest.fn();
    const user = userEvent.setup();
    renderWithProviders(
      <ComboboxSearch placeholder="Pilih" fetchFn={mockFetch} onChange={onChange} />
    );

    await user.click(screen.getByText('Pilih'));

    await waitFor(() => {
      expect(screen.getByText('Option A')).toBeInTheDocument();
    });

    await user.click(screen.getByText('Option A'));
    expect(onChange).toHaveBeenCalledWith('1');
  });
});
