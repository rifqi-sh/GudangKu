import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import type {
  AuthUser,
  IntegrationConfig,
  ManagedUser,
  UserRole,
} from '../types/warehouse';
import {
  deleteManagedUser,
  fetchManagedUsers,
  upsertManagedUser,
} from '../lib/warehouseApi';

interface UsersModalProps {
  open: boolean;
  config: IntegrationConfig;
  authToken: string;
  currentUser: AuthUser;
  onAuthExpired: (message: string) => void;
  onClose: () => void;
}

export function UsersModal({
  open,
  config,
  authToken,
  currentUser,
  onAuthExpired,
  onClose,
}: UsersModalProps) {
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [editingUser, setEditingUser] = useState<ManagedUser | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Form states
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('STAFF');
  const [active, setActive] = useState(true);

  const loadUsers = useCallback(async () => {
    if (!authToken) return;
    setLoading(true);
    setError('');
    try {
      const list = await fetchManagedUsers(config, authToken);
      setUsers(list);
    } catch (err) {
      if (err instanceof Error && err.name === 'AuthRequiredError') {
        onAuthExpired(err.message);
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Gagal memuat daftar akun.'
      );
    } finally {
      setLoading(false);
    }
  }, [authToken, config, onAuthExpired]);

  useEffect(() => {
    if (!open) return;
    setFormOpen(false);
    setEditingUser(null);
    setConfirmDeleteId(null);
    loadUsers();
  }, [open, loadUsers]);

  if (!open) return null;

  const openCreateForm = () => {
    setEditingUser(null);
    setUsername('');
    setFullName('');
    setPassword('');
    setRole('STAFF');
    setActive(true);
    setError('');
    setFormOpen(true);
  };

  const openEditForm = (u: ManagedUser) => {
    setEditingUser(u);
    setUsername(u.username);
    setFullName(u.fullName);
    setPassword('');
    setRole(u.role);
    setActive(u.active);
    setError('');
    setFormOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const cleanUsername = username.trim().toLowerCase();
    if (!cleanUsername || cleanUsername.length < 3) {
      setError('Username minimal 3 karakter.');
      return;
    }
    if (!fullName.trim()) {
      setError('Nama lengkap petugas wajib diisi.');
      return;
    }
    if (!editingUser && password.length < 6) {
      setError('Password akun baru minimal 6 karakter.');
      return;
    }
    if (editingUser && password && password.length < 6) {
      setError('Password baru minimal 6 karakter.');
      return;
    }

    setSaving(true);
    try {
      await upsertManagedUser(config, authToken, {
        id: editingUser?.id,
        username: cleanUsername,
        fullName: fullName.trim(),
        ...(password ? { password } : {}),
        role,
        active,
      });
      setFormOpen(false);
      setEditingUser(null);
      await loadUsers();
    } catch (err) {
      if (err instanceof Error && err.name === 'AuthRequiredError') {
        onAuthExpired(err.message);
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Gagal menyimpan akun pengguna.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (userId: string) => {
    setSaving(true);
    setError('');
    try {
      await deleteManagedUser(config, authToken, userId);
      setConfirmDeleteId(null);
      await loadUsers();
    } catch (err) {
      if (err instanceof Error && err.name === 'AuthRequiredError') {
        onAuthExpired(err.message);
        return;
      }
      setError(
        err instanceof Error ? err.message : 'Gagal menghapus akun pengguna.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/40 backdrop-blur-[2px] p-4">
      <div className="bg-white border border-[#EAE6E0] rounded-2xl w-full max-w-2xl shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#F0EDE8] shrink-0">
          <div>
            <h3 className="font-display text-base font-bold text-zinc-900">
              Kelola Akun Petugas Gudang
            </h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              {config.mode === 'google-sheets'
                ? 'Akun disimpan terenkripsi (hash) di tab Users pada Google Sheets.'
                : 'Akun aktif untuk sesi Mode Sandbox Lokal.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup kelola akun"
            className="p-1 text-zinc-400 hover:text-zinc-700 rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {formOpen ? (
            <form
              onSubmit={handleSave}
              className="p-4 rounded-2xl border border-[#EAE6E0] bg-[#FAF9F7] space-y-3.5"
            >
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-zinc-900">
                  {editingUser
                    ? `Edit Akun (${editingUser.username})`
                    : 'Tambah Akun Petugas Baru'}
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setFormOpen(false);
                    setEditingUser(null);
                  }}
                  className="text-xs text-zinc-500 hover:text-zinc-900"
                >
                  Batal
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Username
                  </label>
                  <input
                    type="text"
                    required
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="staff.gudang"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Nama Lengkap (Otomatis jadi PIC)
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Budi Hartono"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    {editingUser
                      ? 'Password Baru (Kosongkan jika tetap)'
                      : 'Password'}
                  </label>
                  <input
                    type="password"
                    required={!editingUser}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimal 6 karakter"
                    className="w-full px-3 py-2 text-sm bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52]"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Role
                    </label>
                    <select
                      value={role}
                      onChange={(e) =>
                        setRole(e.target.value === 'ADMIN' ? 'ADMIN' : 'STAFF')
                      }
                      disabled={editingUser?.id === currentUser.id}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52] disabled:bg-zinc-100"
                    >
                      <option value="STAFF">Staff Gudang</option>
                      <option value="ADMIN">Admin Gudang</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 mb-1">
                      Status
                    </label>
                    <select
                      value={active ? 'true' : 'false'}
                      onChange={(e) => setActive(e.target.value === 'true')}
                      disabled={editingUser?.id === currentUser.id}
                      className="w-full px-3 py-2 text-sm bg-white border border-[#EAE6E0] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#E87C52]/20 focus:border-[#E87C52] disabled:bg-zinc-100"
                    >
                      <option value="true">Aktif</option>
                      <option value="false">Nonaktif</option>
                    </select>
                  </div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] disabled:opacity-50 rounded-xl transition-colors"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  <span>{editingUser ? 'Simpan Perubahan' : 'Buat Akun'}</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <span className="text-xs text-zinc-500">
                Total {users.length} akun terdaftar
              </span>
              <button
                type="button"
                onClick={openCreateForm}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#E87C52] hover:bg-[#D76B42] rounded-xl transition-colors whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah Akun</span>
              </button>
            </div>
          )}

          {loading ? (
            <div className="py-10 flex items-center justify-center gap-2 text-sm text-zinc-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Memuat daftar akun...</span>
            </div>
          ) : (
            <div className="border border-[#EAE6E0] rounded-2xl overflow-hidden">
              <table className="w-full table-fixed text-left border-collapse">
                <thead>
                  <tr className="bg-[#FAF9F7] border-b border-[#EAE6E0] text-[11px] font-semibold text-zinc-600">
                    <th className="py-2.5 px-3.5 w-[28%]">Petugas</th>
                    <th className="py-2.5 px-3 w-[22%]">Username</th>
                    <th className="py-2.5 px-3 w-[16%]">Role</th>
                    <th className="py-2.5 px-3 w-[16%]">Status</th>
                    <th className="py-2.5 px-3.5 w-[18%] text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F0EDE8] text-xs">
                  {users.length === 0 ? (
                    <tr>
                      <td
                        colSpan={5}
                        className="py-8 text-center text-zinc-500"
                      >
                        Belum ada akun selain kredensial environment server.
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u.id} className="hover:bg-[#FAF9F7]/60">
                        <td className="py-3 px-3.5">
                          <p className="font-semibold text-zinc-900 truncate">
                            {u.fullName}
                          </p>
                          {u.lastLoginAt && (
                            <p className="text-[11px] text-zinc-500 truncate tabular-nums">
                              Login:{' '}
                              {new Date(u.lastLoginAt).toLocaleDateString(
                                'id-ID'
                              )}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-3 font-mono text-zinc-700 truncate">
                          {u.username}
                        </td>
                        <td className="py-3 px-3 text-zinc-700 font-medium">
                          {u.role === 'ADMIN' ? 'Admin' : 'Staff'}
                        </td>
                        <td className="py-3 px-3">
                          {u.active ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700 font-medium">
                              <UserCheck className="w-3.5 h-3.5" />
                              Aktif
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-zinc-500 font-medium">
                              <UserX className="w-3.5 h-3.5" />
                              Nonaktif
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-3.5 text-right">
                          {confirmDeleteId === u.id ? (
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleDelete(u.id)}
                                disabled={saving}
                                className="px-2 py-1 text-[11px] font-semibold bg-red-600 text-white rounded-lg hover:bg-red-700"
                              >
                                Hapus
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="px-2 py-1 text-[11px] text-zinc-600 hover:text-zinc-900"
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditForm(u)}
                                aria-label={`Edit ${u.username}`}
                                className="p-1.5 text-zinc-500 hover:text-zinc-900 rounded-lg hover:bg-zinc-100"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              {u.id !== currentUser.id && (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(u.id)}
                                  aria-label={`Hapus ${u.username}`}
                                  className="p-1.5 text-zinc-400 hover:text-red-600 rounded-lg hover:bg-red-50"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
