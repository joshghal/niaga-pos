'use client';

import { useState, useEffect, useCallback, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useAuthStore } from '@/hooks/use-auth';
import { usersService, User, PermissionOverride } from '@/services/users.service';
import { useRefreshOnFocus } from '@/components/window-manager/window-context';
import { CRUDToolbar, FormMode } from '@/components/shared/crud-toolbar';
import { SpreadsheetGrid, ColDef, RowData } from '@/components/shared/spreadsheet-grid';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Search, KeyRound, Shield } from 'lucide-react';
import { SavingOverlay } from '@/components/shared/saving-overlay';

// ── Role options ────────────────────────────────────────────────────────────
const ROLE_OPTIONS = [
  { value: 'super_admin', label: 'Super Admin' },
  { value: 'admin', label: 'Admin' },
  { value: 'cashier', label: 'Kasir' },
  { value: 'warehouse', label: 'Gudang' },
  { value: 'sales_rep', label: 'Sales' },
  { value: 'viewer', label: 'Viewer' },
];

const roleBadgeColors: Record<string, string> = {
  super_admin: 'bg-red-100 text-red-800',
  admin: 'bg-blue-100 text-blue-800',
  cashier: 'bg-green-100 text-green-800',
  warehouse: 'bg-amber-100 text-amber-800',
  sales_rep: 'bg-purple-100 text-purple-800',
  viewer: 'bg-gray-100 text-gray-800',
};

// ── Column definitions ────────────────────────────────────────────────────────
const COLUMNS: ColDef[] = [
  { key: 'uid', label: 'User ID', width: 130, frozen: true, type: 'text', required: true },
  { key: 'fullName', label: 'Nama', width: 200, frozen: true, type: 'text', required: true },
  { key: 'role', label: 'Role', width: 130, type: 'select', required: true },
  { key: 'isActive', label: 'Aktif', width: 70, type: 'checkbox' },
  { key: 'password', label: 'Password', width: 150, type: 'text' },
  { key: 'lastLoginAt', label: 'Login Terakhir', width: 150, type: 'text', readOnly: true },
];

const resources = [
  'pos', 'purchases', 'sales-returns', 'purchase-returns', 'receivables',
  'payables', 'cashbook', 'giro', 'products', 'customers', 'suppliers',
  'categories', 'reports', 'settings', 'users',
];
const actions = ['read', 'create', 'update', 'delete'];

function userToRow(u: User): RowData {
  return {
    _id: u.id,
    uid: u.uid,
    fullName: u.fullName,
    role: u.role,
    isActive: u.isActive,
    password: '',
    lastLoginAt: u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('id-ID') : '-',
  };
}

export default function UsersPage() {
  const { accessToken } = useAuthStore();
  const currentUser = useAuthStore((s) => s.user);
  const isSuperAdmin = currentUser?.role === 'super_admin';

  // Grid state
  const [rows, setRows] = useState<RowData[]>([]);
  const [selectedRowId, setSelectedRowId] = useState<string | null>(null);
  const [editingRowId, setEditingRowId] = useState<string | null>(null);
  const [editBuffer, setEditBuffer] = useState<RowData | null>(null);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [searchValue, setSearchValue] = useState('');

  // Dialogs
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [resetPwDialogOpen, setResetPwDialogOpen] = useState(false);
  const [resetPwValue, setResetPwValue] = useState('');
  const [permissionsDialogOpen, setPermissionsDialogOpen] = useState(false);
  const [permissions, setPermissions] = useState<Record<string, Record<string, boolean>>>({});

  const mode: FormMode = editingRowId
    ? editingRowId === '__new__'
      ? 'add'
      : 'edit'
    : 'view';

  // ── Data loading ──────────────────────────────────────────────────────────
  const loadUsers = useCallback(
    async (pageNum: number, append = false) => {
      if (!accessToken) return;
      try {
        if (append) setLoadingMore(true);
        else setLoading(true);
        const result = await usersService.getUsers(
          { page: pageNum, limit: 50, search: searchValue || undefined },
          accessToken,
        );
        const newRows = result.data.map(userToRow);
        if (append) {
          setRows((prev) => [...prev, ...newRows]);
        } else {
          setRows(newRows);
        }
        setTotal(result.meta.total);
        setHasMore(pageNum < result.meta.totalPages);
        setPage(pageNum);
      } catch {
        toast.error('Gagal memuat daftar user');
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [accessToken, searchValue],
  );

  useEffect(() => {
    loadUsers(1);
  }, [loadUsers]);

  useRefreshOnFocus(() => loadUsers(1));

  const loadMore = useCallback(() => {
    if (!loadingMore && hasMore) {
      loadUsers(page + 1, true);
    }
  }, [loadUsers, page, hasMore, loadingMore]);

  // ── CRUD handlers ─────────────────────────────────────────────────────────
  const handleAdd = useCallback(() => {
    const newRow: RowData = {
      _id: '__new__',
      uid: '',
      fullName: '',
      role: 'cashier',
      isActive: true,
      password: '',
      lastLoginAt: '-',
    };
    setRows((prev) => [...prev, newRow]);
    setSelectedRowId('__new__');
    setEditingRowId('__new__');
    setEditBuffer({ ...newRow });
  }, []);

  const handleEdit = useCallback(() => {
    if (!selectedRowId || selectedRowId === '__new__') return;
    const row = rows.find((r) => r._id === selectedRowId);
    if (!row) return;
    setEditingRowId(selectedRowId);
    setEditBuffer({ ...row, password: '' });
  }, [selectedRowId, rows]);

  const handleCancel = useCallback(() => {
    if (editingRowId === '__new__') {
      setRows((prev) => prev.filter((r) => r._id !== '__new__'));
      setSelectedRowId(null);
    }
    setEditingRowId(null);
    setEditBuffer(null);
  }, [editingRowId]);

  const handleSave = useCallback(async () => {
    if (!editBuffer || !accessToken) return;

    const { uid, fullName, role, isActive, password } = editBuffer;
    if (!uid || !fullName || !role) {
      toast.error('User ID, Nama, dan Role wajib diisi');
      return;
    }

    try {
      setSaving(true);
      if (editingRowId === '__new__') {
        if (!password || String(password).length < 4) {
          toast.error('Password minimal 4 karakter');
          setSaving(false);
          return;
        }
        await usersService.createUser(
          { uid: String(uid), fullName: String(fullName), password: String(password), role: String(role), isActive: !!isActive },
          accessToken,
        );
        toast.success('User berhasil ditambahkan');
      } else {
        await usersService.updateUser(
          editingRowId!,
          { fullName: String(fullName), role: String(role), isActive: !!isActive },
          accessToken,
        );
        toast.success('User berhasil diperbarui');
      }
      setEditingRowId(null);
      setEditBuffer(null);
      setSelectedRowId(null);
      loadUsers(1);
    } catch (err: any) {
      toast.error(err.message || 'Gagal menyimpan');
    } finally {
      setSaving(false);
    }
  }, [editBuffer, editingRowId, accessToken, loadUsers]);

  const confirmDelete = useCallback(async () => {
    if (!selectedRowId || !accessToken) return;
    try {
      await usersService.deleteUser(selectedRowId, accessToken);
      toast.success('User berhasil dinonaktifkan');
      setDeleteDialogOpen(false);
      setSelectedRowId(null);
      loadUsers(1);
    } catch (err: any) {
      toast.error(err.message || 'Gagal menghapus');
    }
  }, [selectedRowId, accessToken, loadUsers]);

  // ── Reset password ────────────────────────────────────────────────────────
  const handleResetPassword = useCallback(async () => {
    if (!selectedRowId || !accessToken || resetPwValue.length < 4) {
      toast.error('Password minimal 4 karakter');
      return;
    }
    try {
      await usersService.resetPassword(selectedRowId, resetPwValue, accessToken);
      toast.success('Password berhasil direset');
      setResetPwDialogOpen(false);
      setResetPwValue('');
    } catch (err: any) {
      toast.error(err.message || 'Gagal reset password');
    }
  }, [selectedRowId, accessToken, resetPwValue]);

  // ── Permissions ───────────────────────────────────────────────────────────
  const handleOpenPermissions = useCallback(async () => {
    if (!selectedRowId || !accessToken) return;
    try {
      const result = await usersService.getPermissions(selectedRowId, accessToken);
      const permsMap: Record<string, Record<string, boolean>> = {};
      result.data.forEach((p: PermissionOverride) => {
        if (!permsMap[p.resource]) permsMap[p.resource] = {};
        permsMap[p.resource][p.action] = p.granted;
      });
      setPermissions(permsMap);
      setPermissionsDialogOpen(true);
    } catch (err: any) {
      toast.error(err.message || 'Gagal memuat permissions');
    }
  }, [selectedRowId, accessToken]);

  const handleSavePermissions = useCallback(async () => {
    if (!selectedRowId || !accessToken) return;
    const permList: Array<{ resource: string; action: string; granted: boolean }> = [];
    Object.entries(permissions).forEach(([resource, acts]) => {
      Object.entries(acts).forEach(([action, granted]) => {
        permList.push({ resource, action, granted });
      });
    });
    try {
      await usersService.updatePermissions(selectedRowId, permList, accessToken);
      toast.success('Permissions berhasil diperbarui');
      setPermissionsDialogOpen(false);
    } catch (err: any) {
      toast.error(err.message || 'Gagal menyimpan permissions');
    }
  }, [selectedRowId, accessToken, permissions]);

  const togglePermission = (resource: string, action: string) => {
    setPermissions((prev) => {
      const newPerms = { ...prev };
      if (!newPerms[resource]) newPerms[resource] = {};
      newPerms[resource][action] = !newPerms[resource]?.[action];
      return newPerms;
    });
  };

  // ── Buffer update ─────────────────────────────────────────────────────────
  const handleUpdateBuffer = useCallback((key: string, value: string | number | boolean) => {
    setEditBuffer((prev) => (prev ? { ...prev, [key]: value } : null));
  }, []);

  // ── Cell override ─────────────────────────────────────────────────────────
  const renderCellOverride = useCallback(
    (row: RowData, col: ColDef, editing: boolean): ReactNode | undefined => {
      // role — select
      if (col.key === 'role') {
        const val = editing ? String(editBuffer?.role ?? 'cashier') : String(row.role ?? 'cashier');
        if (!editing) {
          const label = ROLE_OPTIONS.find((r) => r.value === val)?.label ?? val;
          return <Badge className={`text-[10px] ${roleBadgeColors[val] || ''}`}>{label}</Badge>;
        }
        return (
          <select
            className="h-7 w-full border-0 bg-transparent px-1 pr-5 text-xs outline-none"
            value={val}
            onChange={(e) => handleUpdateBuffer('role', e.target.value)}
          >
            {ROLE_OPTIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
        );
      }

      // password — only visible/editable when adding new
      if (col.key === 'password') {
        if (editingRowId !== '__new__') {
          return <span className="block px-2 text-xs text-muted-foreground">***</span>;
        }
        if (!editing) {
          return <span className="block px-2 text-xs text-muted-foreground">-</span>;
        }
        return (
          <input
            className="h-7 w-full border-0 bg-transparent px-2 text-xs outline-none focus:ring-1 focus:ring-primary"
            type="password"
            value={String(editBuffer?.password ?? '')}
            onChange={(e) => handleUpdateBuffer('password', e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') handleSave();
              if (e.key === 'Escape') handleCancel();
            }}
            placeholder="Min. 4 karakter"
          />
        );
      }

      // uid — read-only in edit mode (only editable in add)
      if (col.key === 'uid' && editing && editingRowId !== '__new__') {
        return (
          <span className="block truncate px-2 text-xs text-muted-foreground">
            {String(editBuffer?.uid ?? '')}
          </span>
        );
      }

      return undefined;
    },
    [editBuffer, editingRowId, handleUpdateBuffer, handleSave, handleCancel],
  );

  const selectedName = rows.find((r) => r._id === selectedRowId)?.fullName ?? '';

  return (
    <div className="relative flex h-full flex-col gap-1.5 p-3">
      {saving && <SavingOverlay message="Menyimpan data pengguna..." />}
      <CRUDToolbar
        mode={mode}
        onAdd={handleAdd}
        onEdit={handleEdit}
        onSave={handleSave}
        onDelete={isSuperAdmin ? () => setDeleteDialogOpen(true) : undefined}
        onCancel={handleCancel}
        loading={loading}
        canEdit={!!selectedRowId && selectedRowId !== '__new__'}
        canDelete={!!selectedRowId && selectedRowId !== '__new__' && isSuperAdmin}
        extraButtons={
          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="absolute left-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Cari user..."
                value={searchValue}
                onChange={(e) => setSearchValue(e.target.value)}
                className="h-7 w-48 pl-7 text-xs"
              />
            </div>
            {isSuperAdmin && selectedRowId && selectedRowId !== '__new__' && mode === 'view' && (
              <>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={() => setResetPwDialogOpen(true)}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  Reset Password
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={handleOpenPermissions}
                >
                  <Shield className="h-3.5 w-3.5" />
                  Permissions
                </Button>
              </>
            )}
          </div>
        }
      />

      <SpreadsheetGrid
        columns={COLUMNS}
        rows={rows}
        selectedRowId={selectedRowId}
        editingRowId={editingRowId}
        editBuffer={editBuffer}
        onSelectRow={setSelectedRowId}
        onStartEdit={(id) => {
          setSelectedRowId(id);
          const row = rows.find((r) => r._id === id);
          if (row) {
            setEditingRowId(id);
            setEditBuffer({ ...row, password: '' });
          }
        }}
        onUpdateBuffer={handleUpdateBuffer}
        onSaveRow={handleSave}
        onCancelEdit={handleCancel}
        onLoadMore={loadMore}
        loading={loading}
        hasMore={hasMore}
        loadingMore={loadingMore}
        renderCellOverride={renderCellOverride}
        infoBar={<span>{total} pengguna</span>}
      />

      {/* Delete dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nonaktifkan User</DialogTitle>
            <DialogDescription>
              Apakah Anda yakin ingin menonaktifkan user <strong>{selectedName}</strong>?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>Batal</Button>
            <Button variant="destructive" onClick={confirmDelete}>Nonaktifkan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reset Password Dialog */}
      <Dialog open={resetPwDialogOpen} onOpenChange={setResetPwDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset Password</DialogTitle>
            <DialogDescription>
              Reset password untuk user <strong>{selectedName}</strong>
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <Label htmlFor="resetPw">Password Baru</Label>
            <Input
              id="resetPw"
              type="password"
              value={resetPwValue}
              onChange={(e) => setResetPwValue(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setResetPwDialogOpen(false); setResetPwValue(''); }}>Batal</Button>
            <Button onClick={handleResetPassword}>Reset</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Permissions Dialog */}
      <Dialog open={permissionsDialogOpen} onOpenChange={setPermissionsDialogOpen}>
        <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Permissions</DialogTitle>
            <DialogDescription>
              Atur hak akses untuk user <strong>{selectedName}</strong>
            </DialogDescription>
          </DialogHeader>
          <div className="py-4">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b">
                  <th className="text-left pb-2">Resource</th>
                  {actions.map((action) => (
                    <th key={action} className="text-center pb-2 capitalize">{action}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {resources.map((resource) => (
                  <tr key={resource} className="border-b">
                    <td className="py-2">{resource}</td>
                    {actions.map((action) => (
                      <td key={action} className="text-center py-2">
                        <Checkbox
                          checked={!!permissions[resource]?.[action]}
                          onCheckedChange={() => togglePermission(resource, action)}
                        />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPermissionsDialogOpen(false)}>Batal</Button>
            <Button onClick={handleSavePermissions}>Simpan</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
