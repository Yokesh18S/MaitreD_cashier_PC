import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  Switch,
  Modal,
  StyleSheet,
  Image,
  ActivityIndicator,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Picker } from '@react-native-picker/picker';
import { Plus, Minus, Edit2, Trash2, Sparkles, Upload, X, Search } from 'lucide-react-native';
import { api } from '../../services/api';
import { COLORS } from '../../utils/theme';

export default function MenuManagement({ restaurantId }) {
  const [items, setItems] = useState([]);
  const [categories, setCategories] = useState([]);
  const [search, setSearch] = useState('');
  const [regionFilter, setRegionFilter] = useState('All');
  const [catFilter, setCatFilter] = useState('All');
  const [loading, setLoading] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: '',
    item_code: '',
    price: '',
    category_name: '',
    region: 'South Indian',
    ac_type: 'Both',
    stock_quantity: '0',
    image_url: '',
    is_available: true,
  });

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [iRes, cRes] = await Promise.all([
        api.get('/menu/items', { params: { restaurant_id: restaurantId } }),
        api.get('/menu/categories', { params: { restaurant_id: restaurantId } }),
      ]);
      setItems(Array.isArray(iRes.data) ? iRes.data : iRes.data?.items || []);
      setCategories(Array.isArray(cRes.data) ? cRes.data : cRes.data?.categories || []);
    } catch (_) {
    } finally {
      setLoading(false);
    }
  }, [restaurantId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openModal = (item = null) => {
    setEditing(item);
    setForm(
      item
        ? {
            name: item.name || '',
            item_code: item.item_code || item.product_code || '',
            price: String(item.price ?? ''),
            category_name: item.category_name || item.category || '',
            region: item.region || 'South Indian',
            ac_type: item.ac_type || 'Both',
            stock_quantity: String(item.stock_quantity ?? 0),
            image_url: item.image_url || '',
            is_available: item.is_available !== false,
          }
        : {
            name: '',
            item_code: '',
            price: '',
            category_name: categories[0]?.name || '',
            region: 'South Indian',
            ac_type: 'Both',
            stock_quantity: '0',
            image_url: '',
            is_available: true,
          }
    );
    setModalOpen(true);
  };

  const handleSave = async () => {
    const payload = {
      ...form,
      price: Number(form.price || 0),
      stock_quantity: Number(form.stock_quantity || 0),
      restaurant_id: restaurantId,
    };
    try {
      if (editing?.id) {
        await api.patch(`/menu/items/${editing.id}`, payload);
      } else {
        await api.post('/menu/items', payload);
      }
      setModalOpen(false);
      loadData();
    } catch (_) {}
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/menu/items/${id}`);
      loadData();
    } catch (_) {}
  };

  const handleToggleAvail = async (item) => {
    const next = item.is_available === false;
    setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, is_available: next } : x)));
    try {
      await api.patch(`/menu/items/${item.id}`, { is_available: next });
    } catch (_) {}
  };

  const handleAdjustStock = async (item, delta) => {
    const nextQty = Math.max(0, Number(item.stock_quantity || 0) + delta);
    setItems((prev) => prev.map((x) => (x.id === item.id ? { ...x, stock_quantity: nextQty } : x)));
    try {
      await api.patch(`/menu/items/${item.id}`, { stock_quantity: nextQty });
    } catch (_) {}
  };

  const handleUploadImage = async () => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (res.canceled || !res.assets?.[0]) return;
    const asset = res.assets[0];
    const fd = new FormData();
    fd.append('file', { uri: asset.uri, name: asset.fileName || 'menu.jpg', type: asset.mimeType || 'image/jpeg' });
    try {
      const upRes = await api.post('/menu/upload-image', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      if (upRes.data?.url || upRes.data?.image_url) {
        setForm((f) => ({ ...f, image_url: upRes.data.url || upRes.data.image_url }));
      }
    } catch (_) {}
  };

  const handleGenerateAiImage = async (id) => {
    if (!id) return;
    try {
      const res = await api.post(`/menu/items/${id}/generate-image`);
      if (res.data?.image_url) {
        setForm((f) => ({ ...f, image_url: res.data.image_url }));
        loadData();
      }
    } catch (_) {}
  };

  const filtered = items.filter((it) => {
    const q = search.trim().toLowerCase();
    if (q && !`${it.name} ${it.item_code} ${it.id}`.toLowerCase().includes(q)) return false;
    if (regionFilter !== 'All' && String(it.region || '') !== regionFilter) return false;
    if (catFilter !== 'All' && String(it.category_name || it.category || '') !== catFilter) return false;
    return true;
  });

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={styles.searchBox}>
          <Search size={16} color={COLORS.textMuted} />
          <TextInput
            style={styles.searchInput}
            value={search}
            onChangeText={setSearch}
            placeholder="Search by name, code, or ID..."
          />
        </View>
        <TouchableOpacity style={styles.addBtn} onPress={() => openModal(null)}>
          <Plus size={16} color="#fff" />
          <Text style={styles.addBtnText}>Add Menu Item</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.filterRow}>
        {['All', 'South Indian', 'North Indian'].map((r) => (
          <TouchableOpacity
            key={r}
            style={[styles.pill, regionFilter === r && styles.pillActive]}
            onPress={() => setRegionFilter(r)}
          >
            <Text style={[styles.pillText, regionFilter === r && styles.pillTextActive]}>{r}</Text>
          </TouchableOpacity>
        ))}
        <View style={{ width: 14 }} />
        {['All', ...categories.map((c) => c.name || c)].map((c) => (
          <TouchableOpacity
            key={c}
            style={[styles.pill, catFilter === c && styles.pillActive]}
            onPress={() => setCatFilter(c)}
          >
            <Text style={[styles.pillText, catFilter === c && styles.pillTextActive]}>{c}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator style={{ marginTop: 40 }} color={COLORS.accent} />
      ) : (
        <ScrollView style={styles.list}>
          {filtered.map((item) => (
            <View key={String(item.id)} style={styles.row}>
              {item.image_url ? (
                <Image source={{ uri: item.image_url }} style={styles.thumb} />
              ) : (
                <View style={styles.thumbPlaceholder}>
                  <Text style={styles.codeTxt}>{item.item_code || item.id}</Text>
                </View>
              )}
              <View style={{ flex: 1 }}>
                <Text style={styles.itemName}>{item.name}</Text>
                <Text style={styles.itemMeta}>
                  Code: {item.item_code || '-'} • {item.category_name || item.category || 'General'} • {item.ac_type || 'Both'}
                </Text>
              </View>
              <Text style={styles.price}>₹{Number(item.price || 0).toFixed(2)}</Text>
              <View style={styles.stockBox}>
                <TouchableOpacity style={styles.stepBtn} onPress={() => handleAdjustStock(item, -1)}>
                  <Minus size={14} color={COLORS.primary} />
                </TouchableOpacity>
                <Text style={styles.stockVal}>{item.stock_quantity ?? 0}</Text>
                <TouchableOpacity style={styles.stepBtn} onPress={() => handleAdjustStock(item, 1)}>
                  <Plus size={14} color={COLORS.primary} />
                </TouchableOpacity>
              </View>
              <Switch value={item.is_available !== false} onValueChange={() => handleToggleAvail(item)} />
              <TouchableOpacity style={styles.iconBtn} onPress={() => openModal(item)}>
                <Edit2 size={16} color={COLORS.accent} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.iconBtn} onPress={() => handleDelete(item.id)}>
                <Trash2 size={16} color={COLORS.danger} />
              </TouchableOpacity>
            </View>
          ))}
        </ScrollView>
      )}

      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editing ? 'Edit Menu Item' : 'Add Menu Item'}</Text>
              <TouchableOpacity onPress={() => setModalOpen(false)}>
                <X size={20} color={COLORS.textMuted} />
              </TouchableOpacity>
            </View>
            <ScrollView style={{ maxHeight: 450 }}>
              <Text style={styles.label}>Item Name</Text>
              <TextInput style={styles.input} value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Item Code</Text>
                  <TextInput style={styles.input} value={form.item_code} onChangeText={(v) => setForm({ ...form, item_code: v })} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Price (₹)</Text>
                  <TextInput style={styles.input} keyboardType="decimal-pad" value={form.price} onChangeText={(v) => setForm({ ...form, price: v })} />
                </View>
              </View>
              <Text style={styles.label}>Category</Text>
              <TextInput style={styles.input} value={form.category_name} onChangeText={(v) => setForm({ ...form, category_name: v })} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>Region</Text>
                  <Picker selectedValue={form.region} onValueChange={(v) => setForm({ ...form, region: v })}>
                    <Picker.Item label="South Indian" value="South Indian" />
                    <Picker.Item label="North Indian" value="North Indian" />
                    <Picker.Item label="Beverages" value="Beverages" />
                  </Picker>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>AC Type</Text>
                  <Picker selectedValue={form.ac_type} onValueChange={(v) => setForm({ ...form, ac_type: v })}>
                    <Picker.Item label="Both" value="Both" />
                    <Picker.Item label="AC Only" value="AC" />
                    <Picker.Item label="Non-AC Only" value="Non-AC" />
                  </Picker>
                </View>
              </View>
              <View style={{ flexDirection: 'row', gap: 10, marginTop: 12 }}>
                <TouchableOpacity style={styles.uploadBtn} onPress={handleUploadImage}>
                  <Upload size={15} color={COLORS.primary} />
                  <Text style={styles.uploadTxt}>Upload Image</Text>
                </TouchableOpacity>
                {editing?.id && (
                  <TouchableOpacity style={styles.aiBtn} onPress={() => handleGenerateAiImage(editing.id)}>
                    <Sparkles size={15} color="#fff" />
                    <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>AI Generate Image</Text>
                  </TouchableOpacity>
                )}
              </View>
            </ScrollView>
            <View style={styles.modalActions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalOpen(false)}>
                <Text>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
                <Text style={{ color: '#fff', fontWeight: '700' }}>Save Item</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topRow: { flexDirection: 'row', gap: 12, marginBottom: 12 },
  searchBox: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 12 },
  searchInput: { flex: 1, paddingVertical: 8, fontSize: 14 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.accent, paddingHorizontal: 16, borderRadius: 8, justifyContent: 'center' },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: 12 },
  pill: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border },
  pillActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  pillText: { fontSize: 12, fontWeight: '600', color: COLORS.text },
  pillTextActive: { color: '#fff' },
  list: { flex: 1, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, padding: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  thumb: { width: 44, height: 44, borderRadius: 8 },
  thumbPlaceholder: { width: 44, height: 44, borderRadius: 8, backgroundColor: COLORS.surfaceAlt, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: COLORS.border },
  codeTxt: { fontSize: 11, fontWeight: '700', color: COLORS.textMuted },
  itemName: { fontSize: 14, fontWeight: '700', color: COLORS.text },
  itemMeta: { fontSize: 12, color: COLORS.textMuted },
  price: { fontSize: 14, fontWeight: '800', color: COLORS.accent, minWidth: 70, textAlign: 'right' },
  stockBox: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stepBtn: { width: 26, height: 26, borderRadius: 6, borderWidth: 1, borderColor: COLORS.border, justifyContent: 'center', alignItems: 'center' },
  stockVal: { fontWeight: '700', minWidth: 24, textAlign: 'center' },
  iconBtn: { padding: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 480, backgroundColor: '#fff', borderRadius: 14, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 },
  modalTitle: { fontSize: 18, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginTop: 10, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  uploadBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderWidth: 1, borderColor: COLORS.border, paddingVertical: 9, borderRadius: 8 },
  uploadTxt: { fontSize: 12, fontWeight: '700', color: COLORS.primary },
  aiBtn: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#7C3AED', paddingVertical: 9, borderRadius: 8 },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  saveBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 8, backgroundColor: COLORS.accent },
});
