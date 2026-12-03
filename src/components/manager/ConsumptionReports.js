import React, { useState, useEffect, useCallback } from 'react';
import { View, Text, TextInput, TouchableOpacity, ScrollView, StyleSheet } from 'react-native';
import { Picker } from '@react-native-picker/picker';
import { Plus, Save } from 'lucide-react-native';
import { api } from '../../services/api';
import { getBusinessDate } from '../../services/billCounter';
import { COLORS } from '../../utils/theme';

export default function ConsumptionReports({ restaurantId }) {
  const [tab, setTab] = useState('tally'); // 'tally' | 'recipes'
  const [reportDate, setReportDate] = useState(getBusinessDate());
  const [tallyRows, setTallyRows] = useState([]);

  const [menuItems, setMenuItems] = useState([]);
  const [inventoryItems, setInventoryItems] = useState([]);
  const [selectedMenuId, setSelectedMenuId] = useState('');
  const [recipeRows, setRecipeRows] = useState([]);

  const loadTally = useCallback(async () => {
    try {
      const res = await api.get('/reports/consumption', {
        params: { report_date: reportDate, restaurant_id: restaurantId },
      });
      setTallyRows(Array.isArray(res.data) ? res.data : res.data?.items || []);
    } catch (_) {}
  }, [reportDate, restaurantId]);

  const loadRecipesData = useCallback(async () => {
    try {
      const [mRes, iRes, rRes] = await Promise.all([
        api.get('/menu/items', { params: { restaurant_id: restaurantId } }),
        api.get('/inventory', { params: { restaurant_id: restaurantId } }),
        api.get('/recipes', { params: { restaurant_id: restaurantId } }),
      ]);
      const mList = Array.isArray(mRes.data) ? mRes.data : mRes.data?.items || [];
      const iList = Array.isArray(iRes.data) ? iRes.data : iRes.data?.items || [];
      const rList = Array.isArray(rRes.data) ? rRes.data : rRes.data?.recipes || [];
      setMenuItems(mList);
      setInventoryItems(iList);
      setRecipeRows(rList);
      if (mList[0] && !selectedMenuId) setSelectedMenuId(String(mList[0].id));
    } catch (_) {}
  }, [restaurantId, selectedMenuId]);

  useEffect(() => {
    if (tab === 'tally') loadTally();
    else loadRecipesData();
  }, [tab, loadTally, loadRecipesData]);

  const currentMenuRecipes = recipeRows.filter((r) => String(r.menu_item_id) === String(selectedMenuId));

  const addIngredientToRecipe = () => {
    const firstInv = inventoryItems[0];
    setRecipeRows((prev) => [
      ...prev,
      {
        id: `tmp_${Date.now()}`,
        menu_item_id: selectedMenuId,
        inventory_item_id: firstInv?.id || '',
        ingredient_name: firstInv?.name || '',
        quantity: '0.1',
        unit: firstInv?.unit || 'kg',
      },
    ]);
  };

  const saveRecipes = async () => {
    try {
      await api.post('/recipes', {
        restaurant_id: restaurantId,
        menu_item_id: selectedMenuId,
        ingredients: currentMenuRecipes.map((r) => ({
          inventory_item_id: r.inventory_item_id,
          quantity: Number(r.quantity || 0),
          unit: r.unit,
        })),
      });
    } catch (_) {}
  };

  return (
    <View style={styles.container}>
      <View style={styles.tabRow}>
        <TouchableOpacity style={[styles.tab, tab === 'tally' && styles.tabActive]} onPress={() => setTab('tally')}>
          <Text style={[styles.tabTxt, tab === 'tally' && styles.tabTxtActive]}>Daily Tally</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.tab, tab === 'recipes' && styles.tabActive]} onPress={() => setTab('recipes')}>
          <Text style={[styles.tabTxt, tab === 'recipes' && styles.tabTxtActive]}>Manage Recipes</Text>
        </TouchableOpacity>
      </View>

      {tab === 'tally' ? (
        <View style={{ flex: 1 }}>
          <View style={styles.filterBar}>
            <TextInput style={styles.dateInput} value={reportDate} onChangeText={setReportDate} placeholder="YYYY-MM-DD" />
            <TouchableOpacity style={styles.loadBtn} onPress={loadTally}>
              <Text style={styles.btnTxt}>Load Tally</Text>
            </TouchableOpacity>
          </View>
          <ScrollView style={styles.card}>
            <View style={styles.thRow}>
              <Text style={[styles.th, { flex: 2 }]}>Ingredient</Text>
              <Text style={styles.th}>Theoretical</Text>
              <Text style={styles.th}>Actual</Text>
              <Text style={styles.th}>Variance</Text>
              <Text style={styles.th}>Status</Text>
            </View>
            {tallyRows.map((r, idx) => {
              const theo = Number(r.theoretical_usage || 0);
              const act = Number(r.actual_usage || 0);
              const variance = Number(r.variance ?? act - theo);
              const isHigh = Math.abs(variance) > 0.5;
              return (
                <View key={idx} style={styles.tr}>
                  <Text style={[styles.td, { flex: 2, fontWeight: '700' }]}>{r.ingredient_name || r.name}</Text>
                  <Text style={styles.td}>{theo.toFixed(2)} {r.unit || ''}</Text>
                  <Text style={styles.td}>{act.toFixed(2)} {r.unit || ''}</Text>
                  <Text style={styles.td}>{variance.toFixed(2)}</Text>
                  <View style={[styles.pill, { backgroundColor: isHigh ? COLORS.dangerLight : COLORS.successLight }]}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: isHigh ? COLORS.danger : COLORS.success }}>
                      {isHigh ? 'Variance' : 'Normal'}
                    </Text>
                  </View>
                </View>
              );
            })}
          </ScrollView>
        </View>
      ) : (
        <View style={styles.card}>
          <Text style={styles.label}>Select Menu Item</Text>
          <View style={styles.pickerWrap}>
            <Picker selectedValue={selectedMenuId} onValueChange={(v) => setSelectedMenuId(String(v))}>
              {menuItems.map((m) => (
                <Picker.Item key={String(m.id)} label={m.name} value={String(m.id)} />
              ))}
            </Picker>
          </View>

          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginVertical: 12 }}>
            <TouchableOpacity style={styles.addBtn} onPress={addIngredientToRecipe}>
              <Plus size={15} color="#fff" />
              <Text style={styles.btnTxt}>Add Ingredient</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.saveBtn} onPress={saveRecipes}>
              <Save size={15} color="#fff" />
              <Text style={styles.btnTxt}>Save Recipe</Text>
            </TouchableOpacity>
          </View>

          <ScrollView>
            {currentMenuRecipes.map((row) => (
              <View key={String(row.id)} style={styles.recipeRow}>
                <View style={{ flex: 2 }}>
                  <Picker
                    selectedValue={String(row.inventory_item_id)}
                    onValueChange={(val) =>
                      setRecipeRows((prev) =>
                        prev.map((x) => (x.id === row.id ? { ...x, inventory_item_id: val } : x))
                      )
                    }
                  >
                    {inventoryItems.map((inv) => (
                      <Picker.Item key={String(inv.id)} label={inv.name} value={String(inv.id)} />
                    ))}
                  </Picker>
                </View>
                <TextInput
                  style={[styles.qtyInput, { flex: 1 }]}
                  value={String(row.quantity)}
                  keyboardType="decimal-pad"
                  onChangeText={(txt) =>
                    setRecipeRows((prev) => prev.map((x) => (x.id === row.id ? { ...x, quantity: txt } : x)))
                  }
                />
                <TextInput
                  style={[styles.qtyInput, { flex: 0.7 }]}
                  value={String(row.unit || 'kg')}
                  onChangeText={(txt) =>
                    setRecipeRows((prev) => prev.map((x) => (x.id === row.id ? { ...x, unit: txt } : x)))
                  }
                />
              </View>
            ))}
          </ScrollView>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabRow: { flexDirection: 'row', gap: 10, marginBottom: 14 },
  tab: { paddingHorizontal: 16, paddingVertical: 9, borderRadius: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border },
  tabActive: { backgroundColor: COLORS.primary, borderColor: COLORS.primary },
  tabTxt: { fontWeight: '700', color: COLORS.text },
  tabTxtActive: { color: '#fff' },
  filterBar: { flexDirection: 'row', gap: 10, marginBottom: 12 },
  dateInput: { backgroundColor: '#fff', borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 12, paddingVertical: 8, width: 150 },
  loadBtn: { backgroundColor: COLORS.accent, paddingHorizontal: 16, justifyContent: 'center', borderRadius: 8 },
  btnTxt: { color: '#fff', fontWeight: '700', fontSize: 13 },
  card: { flex: 1, backgroundColor: '#fff', borderRadius: 12, borderWidth: 1, borderColor: COLORS.border, padding: 14 },
  thRow: { flexDirection: 'row', borderBottomWidth: 2, borderBottomColor: COLORS.border, paddingBottom: 8, marginBottom: 6 },
  th: { flex: 1, fontSize: 12, fontWeight: '800', color: COLORS.textMuted },
  tr: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: COLORS.surfaceAlt },
  td: { flex: 1, fontSize: 13, color: COLORS.text },
  pill: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  label: { fontSize: 12, fontWeight: '700', color: COLORS.textMuted, marginBottom: 4 },
  pickerWrap: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, overflow: 'hidden' },
  addBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  saveBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: COLORS.success, paddingHorizontal: 14, paddingVertical: 8, borderRadius: 8 },
  recipeRow: { flexDirection: 'row', gap: 10, alignItems: 'center', marginBottom: 8 },
  qtyInput: { borderWidth: 1, borderColor: COLORS.border, borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8 },
});
