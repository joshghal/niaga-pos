'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { ColumnDef } from '@tanstack/react-table';
import { useAuthStore } from '@/hooks/use-auth';
import { usersService, User, PermissionOverride } from '@/services/users.service';
import { CRUDToolbar, FormMode } from '@/components/shared/crud-toolbar';
import { DataTable } from '@/components/shared/data-table';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const roleOptions = [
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

const userSchema = z.object({
  uid: z.string().min(1, 'User ID wajib diisi'),
  fullName: z.string().min(1, 'Nama lengkap wajib diisi'),
  password: z.string().optional(),
  role: z.string().min(1, 'Role wajib dipilih'),
  isActive: z.boolean().optional(),
});

type UserFormData = z.infer<typeof userSchema>;

export default function UsersPage() {
  const { accessToken } = useAuthStore();
  const user = useAuthStore((s) => s.user);
  const [mode, setMode] = useState<FormMode>('view');
  const [loading, setLoading] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [pagination, setPagination] = useState({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [searchValue, setSearchValue] = useState('');
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [resetPwDialogOpen, setResetPwDialogOpen] = useState(false);
  const [resetPwValue, setResetPwValue] = useState('');
  const [permissionsDialogOpen, setPermissionsDialogOpen] = useState(false);
  const [permissions, setPermissions] = useState<Record<string, Record<string, boolean>>>({});

  const {
    register,
    handleSubmit,
    reset,
    setValue,
    watch,
    formState: { errors },
  } = useForm<UserFormData>({
    resolver: zodResolver(userSchema),
    defaultValues: { isActive: true, role: 'cashier' },
  });

  const isActive = watch('isActive');
  const roleValue = watch('role');

  const fetchUsers = async (page = 1) => {
    if (!accessToken) return;
    setLoading(true);
    try {
      const result = await usersService.getUsers({ page, limit: 20, search: searchValue || undefined }, accessToken);
      setUsers(result.data);
      setPagination(result.meta);
    } catch {
      toast.error('Gagal memuat daftar user');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchUsers(); }, [accessToken]);

  const handleSearch = (value: string) => {
    setSearchValue(value);
  };

  useEffect(() => {
    const timer = setTimeout(() => fetchUsers(), 300);
    return () => clearTimeout(timer);
  }, [searchValue]);

  const handleAdd = () => {
    setSelectedUser(null);
    reset({ uid: '', fullName: '', password: '', role: 'cashier', isActive: true });
    setMode('add');
  };

  const handleEdit = () => {
    if (!selectedUser) return;
    reset({
      uid: selectedUser.uid,
      fullName: selectedUser.fullName,
      password: '',
      role: selectedUser.role,
      isActive: selectedUser.isActive,
    });
    setMode('edit');
  };

  const handleCancel = () => {
    setMode('view');
    setSelectedUser(null);
  };

  const handleSave = handleSubmit(async (data) => {
    if (!accessToken) return;
    setLoading(true);
    try {
      if (mode === 'add') {
        if (!data.password || data.password.length < 4) {
          toast.error('Password minimal 4 karakter');
          setLoading(false);
          return;
        }
        await usersService.createUser({
          uid: data.uid,
          fullName: data.fullName,
          password: data.password,
          role: data.role,
          isActive: data.isActive,
        }, accessToken);
        toast.success('User berhasil ditambahkan');
      } else if (mode === 'edit' && selectedUser) {
        await usersService.updateUser(selectedUser.id, {
          fullName: data.fullName,
          role: data.role,
          isActive: data.isActive,
        }, accessToken);
        toast.success('User berhasil diperbarui');
      }
      setMode('view');
      fetchUsers();
    } catch (err: any) {
      toast.error(err.message || 'Gagal menyimpan');
    } finally {
      setLoading(false);
    }
  });

  const handleDelete = () => {
    if (!selectedUser) return;
    setDeleteDialogOpen(true);
  };

  const confirmDelete = async () => {
    if (!selectedUser || !accessToken) return;
    try {
      await usersService.deleteUser(selectedUser.id, accessToken);
      toast.success('User berhasil dinonaktifkan');
      setDeleteDialogOpen(false);
      setSelectedUser(null);
      fetchUsers();
    } catch (err: any) {
      toast.error(err.message || 'Gagal menghapus');
    }
  };

  const handleResetPassword = async () => {
    if (!selectedUser || !accessToken || resetPwValue.length < 4) {
      toast.error('Password minimal 4 karakter');
      return;
    }
    try {
      await usersService.resetPassword(selectedUser.id, resetPwValue, accessToken);
      toast.success('Password berhasil direset');
      setResetPwDialogOpen(false);
      setResetPwValue('');
    } catch (err: any) {
      toast.error(err.message || 'Gagal reset password');
    }
  };

  const resources = [
    'pos',
    'purchases',
    'sales-returns',
    'purchase-returns',
    'receivables',
    'payables',
    'cashbook',
    'giro',
    'products',
    'customers',
    'suppliers',
    'categories',
    'reports',
    'settings',
    'users',
  ];

  const actions = ['read', 'create', 'update', 'delete'];

  const handleOpenPermissions = async () => {
    if (!selectedUser || !accessToken) return;
    try {
      const result = await usersService.getPermissions(selectedUser.id, accessToken);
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
  };

  const handleSavePermissions = async () => {
    if (!selectedUser || !accessToken) return;
    const permList: Array<{ resource: string; action: string; granted: boolean }> = [];
    Object.entries(permissions).forEach(([resource, actions]) => {
      Object.entries(actions).forEach(([action, granted]) => {
        permList.push({ resource, action, granted });
      });
    });
    try {
      await usersService.updatePermissions(selectedUser.id, permList, accessToken);
      toast.success('Permissions berhasil diperbarui');
      setPermissionsDialogOpen(false);
    } catch (err: any) {
      toast.error(err.message || 'Gagal menyimpan permissions');
    }
  };

  const togglePermission = (resource: string, action: string) => {
    setPermissions((prev) => {
      const newPerms = { ...prev };
      if (!newPerms[resource]) newPerms[resource] = {};
      newPerms[resource][action] = !newPerms[resource]?.[action];
      return newPerms;
    });
  };

  const columns: ColumnDef<User>[] = [
    { accessorKey: 'uid', header: 'User ID' },
    { accessorKey: 'fullName', header: 'Nama Lengkap' },
    {
      accessorKey: 'role',
      header: 'Role',
      cell: ({ row }) => {
        const role = row.getValue('role') as string;
        const label = roleOptions.find((r) => r.value === role)?.label || role;
        return <Badge className={roleBadgeColors[role] || ''}>{label}</Badge>;
      },
    },
    {
      accessorKey: 'isActive',
      header: 'Status',
      cell: ({ row }) => (
        <Badge variant={row.getValue('isActive') ? 'default' : 'secondary'}>
          {row.getValue('isActive') ? 'Aktif' : 'Nonaktif'}
        </Badge>
      ),
    },
    {
      accessorKey: 'lastLoginAt',
      header: 'Login Terakhir',
      cell: ({ row }) => {
        const val = row.getValue('lastLoginAt') as string | null;
        return val ? new Date(val).toLocaleString('id-ID') : '-';
      },
    },
  ];

  const isSuperAdmin = user?.role === 'super_admin';

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Manajemen Pengguna</h1>

      <CRUDToolbar
        mode={mode}
        onAdd={handleAdd}
        onEdit={selectedUser ? handleEdit : undefined}
        onSave={handleSave}
        onDelete={selectedUser && isSuperAdmin ? handleDelete : undefined}
        onCancel={handleCancel}
        canEdit={!!selectedUser}
        canDelete={!!selectedUser && isSuperAdmin}
        loading={loading}
      />

      {mode !== 'view' ? (
        <Card className="p-6">
          <form onSubmit={handleSave} className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="uid">User ID</Label>
              <Input id="uid" {...register('uid')} disabled={mode === 'edit'} />
              {errors.uid && <p className="text-sm text-destructive mt-1">{errors.uid.message}</p>}
            </div>
            <div>
              <Label htmlFor="fullName">Nama Lengkap</Label>
              <Input id="fullName" {...register('fullName')} />
              {errors.fullName && <p className="text-sm text-destructive mt-1">{errors.fullName.message}</p>}
            </div>
            {mode === 'add' && (
              <div>
                <Label htmlFor="password">Password</Label>
                <Input id="password" type="password" {...register('password')} />
              </div>
            )}
            <div>
              <Label>Role</Label>
              <Select value={roleValue} onValueChange={(v) => setValue('role', v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {roleOptions.map((r) => (
                    <SelectItem key={r.value} value={r.value}>{r.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 pt-6">
              <Checkbox
                id="isActive"
                checked={isActive}
                onCheckedChange={(checked) => setValue('isActive', !!checked)}
              />
              <Label htmlFor="isActive">Aktif</Label>
            </div>
          </form>
          {mode === 'edit' && isSuperAdmin && selectedUser && (
            <div className="mt-4 pt-4 border-t flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setResetPwDialogOpen(true)}
              >
                Reset Password
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleOpenPermissions}
              >
                Edit Permissions
              </Button>
            </div>
          )}
        </Card>
      ) : (
        <DataTable
          columns={columns}
          data={users}
          onRowClick={(row: User) => setSelectedUser(row)}
          selectedRowId={selectedUser?.id}
          pagination={pagination}
          onPageChange={(page: number) => fetchUsers(page)}
          loading={loading}
          searchValue={searchValue}
          onSearch={handleSearch}
          searchPlaceholder="Cari user ID atau nama..."
          getRowId={(row: User) => row.id}
        />
      )}

      {/* Delete Confirmation */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Nonaktifkan User</DialogTitle>
            <DialogDescription>
              Apakah Anda yakin ingin menonaktifkan user &quot;{selectedUser?.fullName}&quot;?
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
              Reset password untuk user &quot;{selectedUser?.fullName}&quot;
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
              Atur hak akses untuk user &quot;{selectedUser?.fullName}&quot;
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
