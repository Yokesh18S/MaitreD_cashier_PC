import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Switch, Modal, StyleSheet } from 'react-native';
import { Plus, Edit2, Trash2, X } from 'lucide-react-native';
import { api } from '../../services/api';
import { COLORS } from '../../utils/theme';

export default function CateringManagement({ restaurantId }) {
  const [packages, setPackages] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', item_code: '', price: '', min_order_qty: '10', is_available: true });

  const loadPackages = useCallback(async () => {
    try {
      const res = await api.get('/catering', { params: { restaurant_id: restaurantId } });
      setPackages(Array.isArray(res.data) ? res.data : res.data?.items || []);
    } catch (_) {}
  }, [restaurantId]);

  useEffect(() => {
    loadPackages();
  }, [loadPackages]);

  const openModal = (pkg = null) => {
    setEditing(pkg);
    setForm(
      pkg
        ? {
            name: pkg.name || '',
            item_code: pkg.item_code || '',
            price: String(pkg.price ?? ''),
            min_order_qty: String(pkg.min_order_qty ?? 10),
            is_available: pkg.is_available !== false,
          }
        : { name: '', item_code: '', price: '', min_order_qty: '10', is_available: true }
    );
    setModalOpen(true);
  };

  const handleSave = async () => {
    const payload = {
      ...form,
      price: Number(form.price || 0),
      min_order_qty: Number(form.min_order_qty || 1),
      restaurant_id: restaurantId,
    };
    try {
      if (editing?.id) {
        await api.patch(`/catering/${editing.id}`, payload);
      } else {
        await api.post('/catering', payload);
      }
      setModalOpen(false);
      loadPackages();
    } catch (_) {}
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/catering/${id}`);
      loadPackages();
    } catch (_) {}
  };

  const handleToggle = async (pkg) => {
    const next = pkg.is_available === false;
    setPackages((p) => p.map((x) => (x.id === pkg.id ? { ...x, is_available: next } : x)));
    try {
      await api.patch(`/catering/${pkg.id}`, { is_available: next });
    } catch (_) {}
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Catering Packages</Text>
        <TouchableOpacity style={styles.addBtn} onPress={() => openModal(null)}>
          <Plus size={16} color="#fff" />
          <Text style={styles.addBtnText}>New Package</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.list}>
        {packages.map((pkg) => (
          <View key={String(pkg.id)} style={styles.row}>
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{pkg.name}</Text>
              <Text style={styles.meta}>Code: {pkg.item_code || '-'} • Min Qty: {pkg.min_order_qty || 1}</Text>
            </View>
            <Text style={styles.price}>₹{Number(pkg.price || 0).toFixed(2)}</Text>
            <Switch value={pkg.is_available !== false} onValueChange={() => handleToggle(pkg)} />
            <TouchableOpacity style={styles.iconBtn} onPress={() => openModal(pkg)}>
              <Edit2 size={16} color={COLORS.accent} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconBtn} onPress={() => handleDelete(pkg.id)}>
              <Trash2 size={16} color={COLORS.danger} />
            </TouchableOpacity>
          </View>
        ))}
      </ScrollView>

      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editing ? 'Edit Catering Package' : 'Add Catering Package'}</Text>
              <TouchableOpacity onPress={() => setModalOpen(false)}><X size={20} color={COLORS.textMuted} /></TouchableOpacity>
            </View>
            <Text style={styles.label}>Package Name</Text>
            <TextInput style={styles.input} value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} />
            <Text style={styles.label}>Item Code</Text>
            <TextInput style={styles.input} value={form.item_code} onChangeText={(v) => setForm({ ...form, item_code: v })} />
            <Text style={styles.label}>Price per Plate/Unit (₹)</Text>
            <TextInput style={styles.input} keyboardType="decimal-pad" value={form.price} onChangeText={(v) => setForm({ ...form, price: v })} />
            <Text style={styles.label}>Minimum Order Qty</Text>
            <TextInput style={styles.input} keyboardType="numeric" value={form.min_order_qty} onChangeText={(v) => setForm({ ...form, min_order_qty: v })} />
            <View style={styles.actions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalOpen(false)}><Text>Cancel</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave}><Text style={{ color: '#fff', fontWeight: '700' }}>Save</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  title: { fontSize: 18, fontWeight: '800', color: COLORS.text },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.accent, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  addBtnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  list: { backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, padding: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  name: { fontSize: 15, fontWeight: '700', color: COLORS.text },
  meta: { fontSize: 12, color: COLORS.textMuted },
  price: { fontSize: 14, fontWeight: '800', color: COLORS.accent, minWidth: 75, textAlign: 'right' },
  iconBtn: { padding: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, backgroundColor: '#fff', borderRadius: 14, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontSize: 17, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginTop: 10, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 18 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  saveBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 8, backgroundColor: COLORS.accent },
});
