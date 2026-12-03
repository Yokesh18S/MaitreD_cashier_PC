import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, Modal, StyleSheet, ActivityIndicator } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { Plus, Camera, Edit2, Trash2, X, Check } from 'lucide-react-native';
import { api } from '../../services/api';
import { getBusinessDate } from '../../services/billCounter';
import { COLORS } from '../../utils/theme';

export default function InventoryManagement({ restaurantId }) {
  const [viewMode, setViewMode] = useState('daily'); // 'daily' | 'overall'
  const [date, setDate] = useState(getBusinessDate());
  const [items, setItems] = useState([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', unit: 'kg', open_stock: '0', purchase: '0', issue: '0' });

  const [scanOpen, setScanOpen] = useState(false);
  const [frontAsset, setFrontAsset] = useState(null);
  const [backAsset, setBackAsset] = useState(null);
  const [scanning, setScanning] = useState(false);
  const [scannedRows, setScannedRows] = useState([]);

  const loadInventory = useCallback(async () => {
    try {
      const res = await api.get('/inventory', { params: { restaurant_id: restaurantId, date } });
      setItems(Array.isArray(res.data) ? res.data : res.data?.items || []);
    } catch (_) {}
  }, [restaurantId, date]);

  useEffect(() => {
    loadInventory();
  }, [loadInventory]);

  const openModal = (it = null) => {
    setEditing(it);
    setForm(
      it
        ? {
            name: it.name || '',
            unit: it.unit || 'kg',
            open_stock: String(it.open_stock ?? 0),
            purchase: String(it.purchase ?? 0),
            issue: String(it.issue ?? 0),
          }
        : { name: '', unit: 'kg', open_stock: '0', purchase: '0', issue: '0' }
    );
    setModalOpen(true);
  };

  const handleSave = async () => {
    const open_stock = Number(form.open_stock || 0);
    const purchase = Number(form.purchase || 0);
    const issue = Number(form.issue || 0);
    const payload = {
      name: form.name,
      unit: form.unit,
      open_stock,
      purchase,
      issue,
      closing_stock: open_stock + purchase - issue,
      date,
      restaurant_id: restaurantId,
    };
    try {
      if (editing?.id) {
        await api.patch(`/inventory/${editing.id}`, payload);
      } else {
        await api.post('/inventory', payload);
      }
      setModalOpen(false);
      loadInventory();
    } catch (_) {}
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/inventory/${id}`);
      loadInventory();
    } catch (_) {}
  };

  const pickSheetImage = async (side) => {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (res.canceled || !res.assets?.[0]) return;
    if (side === 'front') setFrontAsset(res.assets[0]);
    else setBackAsset(res.assets[0]);
  };

  const runAiScan = async () => {
    if (!frontAsset) return;
    setScanning(true);
    try {
      const fd = new FormData();
      fd.append('front', { uri: frontAsset.uri, name: frontAsset.fileName || 'front.jpg', type: frontAsset.mimeType || 'image/jpeg' });
      if (backAsset) {
        fd.append('back', { uri: backAsset.uri, name: backAsset.fileName || 'back.jpg', type: backAsset.mimeType || 'image/jpeg' });
      }
      fd.append('restaurant_id', String(restaurantId));
      fd.append('date', date);
      const res = await api.post('/inventory/scan', fd, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setScannedRows(Array.isArray(res.data?.items) ? res.data.items : Array.isArray(res.data) ? res.data : []);
    } catch (_) {
    } finally {
      setScanning(false);
    }
  };

  const saveBulkScanned = async () => {
    try {
      await api.post('/inventory/bulk', { restaurant_id: restaurantId, date, items: scannedRows });
      setScanOpen(false);
      setScannedRows([]);
      loadInventory();
    } catch (_) {}
  };

  return (
    <View style={styles.container}>
      <View style={styles.topRow}>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>
          {['daily', 'overall'].map((m) => (
            <TouchableOpacity
              key={m}
              style={[styles.pill, viewMode === m && styles.pillActive]}
              onPress={() => setViewMode(m)}
            >
              <Text style={[styles.pillText, viewMode === m && styles.pillTextActive]}>
                {m === 'daily' ? 'Daily Stock' : 'Overall Stock'}
              </Text>
            </TouchableOpacity>
          ))}
          {viewMode === 'daily' && (
            <TextInput style={styles.dateInput} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" />
          )}
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <TouchableOpacity style={styles.scanBtn} onPress={() => setScanOpen(true)}>
            <Camera size={16} color="#fff" />
            <Text style={styles.btnText}>Scan Physical Sheet</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.addBtn} onPress={() => openModal(null)}>
            <Plus size={16} color="#fff" />
            <Text style={styles.btnText}>Add Stock</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ScrollView style={styles.table}>
        <View style={styles.thRow}>
          <Text style={[styles.th, { flex: 2 }]}>Ingredient</Text>
          <Text style={styles.th}>Unit</Text>
          <Text style={styles.th}>Open</Text>
          <Text style={styles.th}>Purchase</Text>
          <Text style={styles.th}>Issue</Text>
          <Text style={styles.th}>Closing</Text>
          <Text style={styles.th}>Actions</Text>
        </View>
        {items.map((it) => {
          const closing = it.closing_stock ?? Number(it.open_stock || 0) + Number(it.purchase || 0) - Number(it.issue || 0);
          return (
            <View key={String(it.id)} style={styles.tr}>
              <Text style={[styles.td, { flex: 2, fontWeight: '700' }]}>{it.name}</Text>
              <Text style={styles.td}>{it.unit || 'kg'}</Text>
              <Text style={styles.td}>{it.open_stock ?? 0}</Text>
              <Text style={styles.td}>{it.purchase ?? 0}</Text>
              <Text style={styles.td}>{it.issue ?? 0}</Text>
              <Text style={[styles.td, { fontWeight: '800', color: COLORS.accent }]}>{closing}</Text>
              <View style={[styles.td, { flexDirection: 'row', gap: 8 }]}>
                <TouchableOpacity onPress={() => openModal(it)}><Edit2 size={15} color={COLORS.accent} /></TouchableOpacity>
                <TouchableOpacity onPress={() => handleDelete(it.id)}><Trash2 size={15} color={COLORS.danger} /></TouchableOpacity>
              </View>
            </View>
          );
        })}
      </ScrollView>

      {/* CRUD Modal */}
      <Modal visible={modalOpen} transparent animationType="fade" onRequestClose={() => setModalOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>{editing ? 'Edit Stock Item' : 'Add Stock Item'}</Text>
              <TouchableOpacity onPress={() => setModalOpen(false)}><X size={20} color={COLORS.textMuted} /></TouchableOpacity>
            </View>
            <Text style={styles.label}>Ingredient Name</Text>
            <TextInput style={styles.input} value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} />
            <Text style={styles.label}>Unit (kg, L, pcs)</Text>
            <TextInput style={styles.input} value={form.unit} onChangeText={(v) => setForm({ ...form, unit: v })} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Open</Text>
                <TextInput style={styles.input} keyboardType="decimal-pad" value={form.open_stock} onChangeText={(v) => setForm({ ...form, open_stock: v })} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Purchase</Text>
                <TextInput style={styles.input} keyboardType="decimal-pad" value={form.purchase} onChangeText={(v) => setForm({ ...form, purchase: v })} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.label}>Issue</Text>
                <TextInput style={styles.input} keyboardType="decimal-pad" value={form.issue} onChangeText={(v) => setForm({ ...form, issue: v })} />
              </View>
            </View>
            <View style={styles.actions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setModalOpen(false)}><Text>Cancel</Text></TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSave}><Text style={styles.btnText}>Save</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Scan Physical Sheet Modal */}
      <Modal visible={scanOpen} transparent animationType="fade" onRequestClose={() => setScanOpen(false)}>
        <View style={styles.backdrop}>
          <View style={[styles.modalCard, { maxWidth: 560 }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>AI Physical Stock Sheet Scanner</Text>
              <TouchableOpacity onPress={() => setScanOpen(false)}><X size={20} color={COLORS.textMuted} /></TouchableOpacity>
            </View>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
              <TouchableOpacity style={styles.pickBtn} onPress={() => pickSheetImage('front')}>
                <Text style={styles.pickTxt}>{frontAsset ? 'Front Selected ✓' : 'Pick Front Sheet'}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.pickBtn} onPress={() => pickSheetImage('back')}>
                <Text style={styles.pickTxt}>{backAsset ? 'Back Selected ✓' : 'Pick Back Sheet'}</Text>
              </TouchableOpacity>
            </View>
            <TouchableOpacity style={styles.scanBtn} onPress={runAiScan} disabled={scanning || !frontAsset}>
              {scanning ? <ActivityIndicator color="#fff" /> : <Text style={styles.btnText}>Scan Sheet via AI</Text>}
            </TouchableOpacity>

            <ScrollView style={{ maxHeight: 240, marginTop: 12 }}>
              {scannedRows.map((row, idx) => (
                <View key={idx} style={styles.tr}>
                  <Text style={[styles.td, { flex: 2 }]}>{row.name}</Text>
                  <Text style={styles.td}>{row.open_stock ?? 0}</Text>
                  <Text style={styles.td}>{row.purchase ?? 0}</Text>
                  <Text style={styles.td}>{row.issue ?? 0}</Text>
                </View>
              ))}
            </ScrollView>

            {scannedRows.length > 0 && (
              <TouchableOpacity style={[styles.saveBtn, { marginTop: 12, flexDirection: 'row', justifyContent: 'center', gap: 6 }]} onPress={saveBulkScanned}>
                <Check size={16} color="#fff" />
                <Text style={styles.btnText}>Bulk Save {scannedRows.length} Rows</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 10 },
  pill: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border },
  pillActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  pillText: { fontSize: 13, fontWeight: '700', color: COLORS.text },
  pillTextActive: { color: '#fff' },
  dateInput: { backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, width: 125 },
  scanBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: '#7C3AED', paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8 },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.accent, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8 },
  btnText: { color: '#fff', fontWeight: '700', fontSize: 13 },
  table: { flex: 1, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, padding: 12 },
  thRow: { flexDirection: 'row', borderBottomWidth: 2, borderBottomColor: COLORS.border, paddingBottom: 8, marginBottom: 6 },
  th: { flex: 1, fontSize: 12, fontWeight: '800', color: COLORS.textMuted },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: COLORS.surfaceAlt },
  td: { flex: 1, fontSize: 13, color: COLORS.text },
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalCard: { width: '100%', maxWidth: 440, backgroundColor: '#fff', borderRadius: 14, padding: 20 },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 },
  modalTitle: { fontSize: 17, fontWeight: '700' },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginTop: 8, marginBottom: 4 },
  input: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 16 },
  cancelBtn: { paddingHorizontal: 14, paddingVertical: 9, borderRadius: 8, borderWidth: 1, borderColor: COLORS.border },
  saveBtn: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 8, backgroundColor: COLORS.accent },
  pickBtn: { flex: 1, borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, padding: 12, alignItems: 'center', backgroundColor: COLORS.surfaceAlt },
  pickTxt: { fontSize: 13, fontWeight: '700', color: COLORS.primary },
});
