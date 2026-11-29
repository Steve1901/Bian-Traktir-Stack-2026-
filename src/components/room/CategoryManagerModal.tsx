import React, { useState } from 'react';
import { X, Tag, Plus, Pencil, Trash2, Check } from 'lucide-react';
import type { Room, EventCategory } from '../../types';
import { CATEGORY_COLOR_PRESETS, hexToRgba } from '../../lib/categoryColors';
import { storageService } from '../../services/storageService';

interface CategoryManagerModalProps {
  isOpen: boolean;
  room: Room | null;
  onClose: () => void;
}

export const CategoryManagerModal: React.FC<CategoryManagerModalProps> = ({
  isOpen,
  room,
  onClose,
}) => {
  const [newName, setNewName] = useState('');
  const [newColor, setNewColor] = useState(CATEGORY_COLOR_PRESETS[0].hex);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editColor, setEditColor] = useState(CATEGORY_COLOR_PRESETS[0].hex);

  if (!isOpen || !room) return null;

  const categories = room.categories || [];

  const getUsageCount = (catId: string) =>
    room.candidateDates.filter((cd) => cd.categoryId === catId).length;

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    storageService.addCategory(room.token, newName.trim(), newColor);
    setNewName('');
    // Rotate to next preset color for convenience
    const nextIdx = (categories.length + 1) % CATEGORY_COLOR_PRESETS.length;
    setNewColor(CATEGORY_COLOR_PRESETS[nextIdx].hex);
  };

  const startEdit = (cat: EventCategory) => {
    setEditingId(cat.id);
    setEditName(cat.name);
    setEditColor(cat.color);
  };

  const handleSaveEdit = (catId: string) => {
    if (!editName.trim()) return;
    storageService.updateCategory(room.token, catId, {
      name: editName.trim(),
      color: editColor,
    });
    setEditingId(null);
  };

  const handleDelete = (cat: EventCategory) => {
    const count = getUsageCount(cat.id);
    const msg =
      count > 0
        ? `Hapus kategori "${cat.name}"? ${count} agenda di dalamnya akan otomatis dipindahkan ke "Lainnya".`
        : `Hapus kategori "${cat.name}"?`;
    if (window.confirm(msg)) {
      storageService.deleteCategory(room.token, cat.id);
      if (editingId === cat.id) setEditingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/40 backdrop-blur-xs animate-in fade-in duration-150">
      <div className="relative w-full max-w-md bg-white rounded-2xl shadow-2xl border border-slate-100 overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between p-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center">
              <Tag className="w-4 h-4" />
            </div>
            <div>
              <h3 className="font-bold text-slate-900 text-sm">Kelola Kategori Acara</h3>
              <p className="text-[11px] text-slate-500">
                Kelompokkan voting berdasarkan jenis acara ({room.token})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Add New Category Form */}
          <form
            onSubmit={handleAdd}
            className="p-3.5 bg-slate-50 rounded-xl border border-slate-200 space-y-3"
          >
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
              Tambah Kategori Baru
            </label>

            <div className="flex items-center gap-2">
              <input
                type="text"
                placeholder="Contoh: Rapat, Evaluasi, Workshop..."
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                maxLength={40}
                className="flex-1 px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:border-blue-600 focus:ring-2 focus:ring-blue-100 outline-none"
              />
              <button
                type="submit"
                disabled={!newName.trim()}
                className="px-3.5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white text-xs font-bold rounded-xl flex items-center gap-1 transition shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Tambah</span>
              </button>
            </div>

            {/* Color Swatches */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 flex-wrap">
                {CATEGORY_COLOR_PRESETS.map((preset) => {
                  const isSelected = newColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      title={preset.name}
                      onClick={() => setNewColor(preset.hex)}
                      className={`w-6 h-6 rounded-full flex items-center justify-center transition ${
                        isSelected ? 'ring-2 ring-offset-2 ring-slate-800 scale-110' : 'hover:scale-105'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    >
                      {isSelected && <Check className="w-3 h-3 text-white stroke-[3]" />}
                    </button>
                  );
                })}
              </div>

              <label className="flex items-center gap-1.5 text-[11px] text-slate-500 cursor-pointer">
                <span>Kustom:</span>
                <input
                  type="color"
                  value={newColor}
                  onChange={(e) => setNewColor(e.target.value)}
                  className="w-6 h-6 rounded cursor-pointer border border-slate-200 p-0 bg-transparent"
                />
              </label>
            </div>
          </form>

          {/* Existing Categories List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                Daftar Kategori ({categories.length})
              </span>
              <span className="text-[10px] text-slate-400">
                Agenda tanpa kategori masuk ke &ldquo;Lainnya&rdquo;
              </span>
            </div>

            {categories.length === 0 ? (
              <div className="p-4 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-400">
                Belum ada kategori. Tambahkan kategori seperti Rapat atau Evaluasi di atas.
              </div>
            ) : (
              <div className="space-y-2">
                {categories.map((cat) => {
                  const isEditing = editingId === cat.id;
                  const count = getUsageCount(cat.id);

                  return (
                    <div
                      key={cat.id}
                      className="p-2.5 rounded-xl border border-slate-200 bg-white space-y-2"
                    >
                      {isEditing ? (
                        <div className="space-y-2.5">
                          <div className="flex items-center gap-2">
                            <input
                              type="text"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              maxLength={40}
                              className="flex-1 px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:bg-white focus:border-blue-600 outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => handleSaveEdit(cat.id)}
                              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold rounded-lg transition"
                            >
                              Simpan
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="px-2 py-1.5 text-slate-500 hover:bg-slate-100 text-[11px] font-semibold rounded-lg transition"
                            >
                              Batal
                            </button>
                          </div>

                          <div className="flex items-center gap-1.5 flex-wrap">
                            {CATEGORY_COLOR_PRESETS.map((preset) => {
                              const selected = editColor.toLowerCase() === preset.hex.toLowerCase();
                              return (
                                <button
                                  key={preset.hex}
                                  type="button"
                                  onClick={() => setEditColor(preset.hex)}
                                  className={`w-5 h-5 rounded-full flex items-center justify-center transition ${
                                    selected ? 'ring-2 ring-offset-1 ring-slate-800' : ''
                                  }`}
                                  style={{ backgroundColor: preset.hex }}
                                >
                                  {selected && <Check className="w-2.5 h-2.5 text-white stroke-[3]" />}
                                </button>
                              );
                            })}
                            <input
                              type="color"
                              value={editColor}
                              onChange={(e) => setEditColor(e.target.value)}
                              className="w-5 h-5 rounded cursor-pointer border border-slate-200 p-0 bg-transparent ml-1"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-3.5 h-3.5 rounded-full shrink-0"
                              style={{ backgroundColor: cat.color }}
                            />
                            <span
                              className="text-xs font-bold px-2 py-0.5 rounded-md truncate"
                              style={{
                                backgroundColor: hexToRgba(cat.color, 0.12),
                                color: cat.color,
                              }}
                            >
                              {cat.name}
                            </span>
                            <span className="text-[11px] text-slate-400 shrink-0">
                              {count} agenda
                            </span>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEdit(cat)}
                              title="Edit Kategori"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-blue-600 hover:bg-slate-50 transition"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(cat)}
                              title="Hapus Kategori"
                              className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-50 transition"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="p-3.5 border-t border-slate-100 bg-slate-50/50 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold rounded-xl transition"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
};
