import { Feather, MaterialCommunityIcons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { UI } from '../constants/uiTokens';
import { Barang, TransaksiStok, UserRole } from '../types';
import { AccessDeniedView } from './AccessDeniedView';
import { PrimaryGradientButton, SecondaryOutlineButton } from './SoftBlueUI';

interface DashboardAlertRowProps {
  item: Barang;
  isLast: boolean;
  onPress: () => void;
}

export const DashboardAlertRow = React.memo(function DashboardAlertRow({
  item,
  isLast,
  onPress,
}: DashboardAlertRowProps) {
  const isHabis = item.stok === 0;
  return (
    <TouchableOpacity
      style={[styles.alertItemCard, isLast && styles.noMarginBottom]}
      activeOpacity={0.78}
      onPress={onPress}
    >
      <View style={styles.alertItemBody}>
        <View style={styles.alertItemTopRow}>
          <Text style={styles.alertItemTitle} numberOfLines={1}>
            {item.nama_barang}
          </Text>
          <View
            style={[
              styles.statusPillSmall,
              isHabis ? styles.dangerPill : styles.warningPill,
            ]}
          >
            <Text
              style={[
                styles.statusPillSmallText,
                isHabis ? styles.dangerPillText : styles.warningPillText,
              ]}
            >
              {item.status_stok}
            </Text>
          </View>
        </View>
        <Text style={styles.alertItemSpecs}>
          {item.kode_barang} • Sisa{' '}
          <Text style={styles.boldRed}>
            {item.stok} {item.satuan}
          </Text>{' '}
          (Min {item.stok_minimum}) • {item.lokasi_rak}
        </Text>
      </View>
      <Feather name="chevron-right" size={16} color={UI.colors.muted} />
    </TouchableOpacity>
  );
});

interface DashboardActivityRowProps {
  trx: TransaksiStok;
  isLast: boolean;
}

export const DashboardActivityRow = React.memo(function DashboardActivityRow({
  trx,
  isLast,
}: DashboardActivityRowProps) {
  const isMasuk = trx.jenis === 'masuk';
  return (
    <View style={[styles.activityItem, isLast && styles.noBorderBottom]}>
      <View
        style={[
          styles.activityCircle,
          isMasuk ? styles.successBgBox : styles.dangerBgBox,
        ]}
      >
        <Feather
          name={isMasuk ? 'arrow-down-left' : 'arrow-up-right'}
          size={15}
          color={isMasuk ? UI.colors.success : UI.colors.dangerDark}
        />
      </View>
      <View style={styles.activityDetails}>
        <View style={styles.activityTopLine}>
          <Text style={styles.activityItemName} numberOfLines={1}>
            {trx.nama_barang}
          </Text>
          <View
            style={[
              styles.activityQtyBadge,
              isMasuk ? styles.successBgBox : styles.dangerBgBox,
            ]}
          >
            <Text
              style={[
                styles.activityItemDiff,
                isMasuk ? styles.successText : styles.dangerText,
              ]}
            >
              {isMasuk ? `+${trx.jumlah}` : `-${trx.jumlah}`} {trx.satuan}
            </Text>
          </View>
        </View>
        <View style={styles.activityBottomLine}>
          <Text style={styles.activityMeta} numberOfLines={1}>
            {trx.tanggal} • {trx.operator} ({trx.role_operator})
          </Text>
          <Text style={styles.activityRemain}>Sisa: {trx.sisa_stok}</Text>
        </View>
      </View>
    </View>
  );
});

interface MutasiHistoryRowProps {
  trx: TransaksiStok;
  isLast: boolean;
}

const MutasiHistoryRow = React.memo(function MutasiHistoryRow({
  trx,
  isLast,
}: MutasiHistoryRowProps) {
  const isMasuk = trx.jenis === 'masuk';
  return (
    <View style={[styles.mutasiItemCard, isLast && styles.noBorderBottom]}>
      <View
        style={[
          styles.mutasiTypeBadge,
          isMasuk ? styles.successBgBox : styles.dangerBgBox,
        ]}
      >
        <Feather
          name={isMasuk ? 'arrow-down-left' : 'arrow-up-right'}
          size={17}
          color={isMasuk ? UI.colors.success : UI.colors.dangerDark}
        />
      </View>
      <View style={styles.mutasiItemInfo}>
        <View style={styles.mutasiItemHeaderRow}>
          <Text style={styles.mutasiItemName} numberOfLines={1}>
            {trx.nama_barang}
          </Text>
          <View
            style={[
              styles.activityQtyBadge,
              isMasuk ? styles.successBgBox : styles.dangerBgBox,
            ]}
          >
            <Text
              style={[
                styles.mutasiItemQty,
                isMasuk ? styles.successText : styles.dangerText,
              ]}
            >
              {isMasuk ? `+${trx.jumlah}` : `-${trx.jumlah}`} {trx.satuan}
            </Text>
          </View>
        </View>
        <View style={styles.mutasiItemMetaRow}>
          <Text style={styles.mutasiItemDate}>{trx.tanggal}</Text>
          <Text style={styles.mutasiItemOperator}>
            {trx.operator} ({trx.role_operator})
          </Text>
        </View>
        <Text style={styles.mutasiItemSisa}>
          Sisa stok:{' '}
          <Text style={styles.boldDark}>
            {trx.sisa_stok} {trx.satuan}
          </Text>
        </Text>
      </View>
    </View>
  );
});

interface MutasiHistoryModalProps {
  isStaff: boolean;
  canMutateStock: boolean;
  scopedTransaksiList: TransaksiStok[];
  bottomInset: number;
  onClose: () => void;
  onOpenStokModal: (type: 'masuk' | 'keluar') => void;
}

export const MutasiHistoryModal = React.memo(function MutasiHistoryModal({
  isStaff,
  canMutateStock,
  scopedTransaksiList,
  bottomInset,
  onClose,
  onOpenStokModal,
}: MutasiHistoryModalProps) {
  const [mutasiFilter, setMutasiFilter] = useState<'semua' | 'masuk' | 'keluar'>('semua');

  const { countMasuk, countKeluar, filteredList } = useMemo(() => {
    let masuk = 0;
    let keluar = 0;
    const filtered: TransaksiStok[] = [];
    for (const trx of scopedTransaksiList) {
      if (trx.jenis === 'masuk') masuk += 1;
      else if (trx.jenis === 'keluar') keluar += 1;
      if (mutasiFilter === 'semua' || trx.jenis === mutasiFilter) {
        filtered.push(trx);
      }
    }
    return { countMasuk: masuk, countKeluar: keluar, filteredList: filtered };
  }, [scopedTransaksiList, mutasiFilter]);

  const keyExtractor = useCallback((item: TransaksiStok) => String(item.id), []);
  const renderItem = useCallback(
    ({ item, index }: { item: TransaksiStok; index: number }) => (
      <MutasiHistoryRow trx={item} isLast={index === filteredList.length - 1} />
    ),
    [filteredList.length]
  );

  return (
    <View style={styles.modalBackdrop}>
      <View
        style={[
          styles.sheetModalContent,
          { paddingBottom: Math.max(bottomInset, 20) },
        ]}
      >
        <View style={styles.sheetHandle} />

        <View style={styles.sheetModalHeader}>
          <View style={styles.sheetHeaderLeft}>
            <View style={[styles.sheetIconCircle, { backgroundColor: UI.colors.primaryLight }]}>
              <MaterialCommunityIcons name="swap-vertical" size={20} color={UI.colors.primary} />
            </View>
            <View>
              <Text style={styles.sheetModalTitle}>
                {isStaff ? 'Riwayat Transaksi Saya' : 'Riwayat Mutasi Stok'}
              </Text>
              <Text style={styles.sheetModalSubtitle}>
                {scopedTransaksiList.length} log pergerakan stok {isStaff ? '(milik Anda)' : ''}
              </Text>
            </View>
          </View>
          <TouchableOpacity style={styles.sheetCloseBtn} onPress={onClose}>
            <Feather name="x" size={18} color={UI.colors.secondary} />
          </TouchableOpacity>
        </View>

        <View style={styles.mutasiFilterRow}>
          <TouchableOpacity
            style={[
              styles.mutasiFilterPill,
              mutasiFilter === 'semua' && styles.mutasiFilterPillActive,
            ]}
            onPress={() => setMutasiFilter('semua')}
          >
            <Text
              style={[
                styles.mutasiFilterText,
                mutasiFilter === 'semua' && styles.mutasiFilterTextActive,
              ]}
            >
              Semua ({scopedTransaksiList.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.mutasiFilterPill,
              mutasiFilter === 'masuk' && styles.mutasiFilterPillActive,
            ]}
            onPress={() => setMutasiFilter('masuk')}
          >
            <View
              style={[
                styles.filterDot,
                { backgroundColor: mutasiFilter === 'masuk' ? '#FFFFFF' : UI.colors.success },
              ]}
            />
            <Text
              style={[
                styles.mutasiFilterText,
                mutasiFilter === 'masuk' && styles.mutasiFilterTextActive,
              ]}
            >
              Masuk ({countMasuk})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.mutasiFilterPill,
              mutasiFilter === 'keluar' && styles.mutasiFilterPillActive,
            ]}
            onPress={() => setMutasiFilter('keluar')}
          >
            <View
              style={[
                styles.filterDot,
                { backgroundColor: mutasiFilter === 'keluar' ? '#FFFFFF' : UI.colors.danger },
              ]}
            />
            <Text
              style={[
                styles.mutasiFilterText,
                mutasiFilter === 'keluar' && styles.mutasiFilterTextActive,
              ]}
            >
              Keluar ({countKeluar})
            </Text>
          </TouchableOpacity>
        </View>

        <FlatList
          data={filteredList}
          keyExtractor={keyExtractor}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          style={styles.mutasiFlatList}
          initialNumToRender={10}
          maxToRenderPerBatch={10}
          windowSize={5}
          removeClippedSubviews={Platform.OS === 'android'}
          ListEmptyComponent={
            <View style={styles.emptyMutasiBox}>
              <Feather name="inbox" size={32} color={UI.colors.muted} />
              <Text style={styles.emptyMutasiText}>
                Belum ada riwayat mutasi untuk filter ini.
              </Text>
            </View>
          }
        />

        {canMutateStock ? (
          <View style={styles.sheetActionRow}>
            <SecondaryOutlineButton
              label="Stok Keluar"
              iconLeft={<Feather name="minus-circle" size={15} color={UI.colors.primary} />}
              onPress={() => {
                onClose();
                onOpenStokModal('keluar');
              }}
              style={{ flex: 1 }}
            />
            <PrimaryGradientButton
              label="Stok Masuk"
              iconLeft={<Feather name="plus-circle" size={15} color="#FFFFFF" />}
              onPress={() => {
                onClose();
                onOpenStokModal('masuk');
              }}
              style={{ flex: 1 }}
            />
          </View>
        ) : (
          <View style={styles.sheetActionRow}>
            <SecondaryOutlineButton
              label="Mode Monitoring (Tutup)"
              onPress={onClose}
              style={{ flex: 1 }}
            />
          </View>
        )}
      </View>
    </View>
  );
});

export interface StockSubmitPayload {
  jenis: 'masuk' | 'keluar';
  barang: Barang;
  jumlah: number;
  catatan: string;
}

interface StockMutationModalProps {
  initialType: 'masuk' | 'keluar';
  canMutateStock: boolean;
  currentRole: UserRole;
  barangList: Barang[];
  todayFormatted: string;
  bottomInset: number;
  onClose: () => void;
  onSubmit: (payload: StockSubmitPayload) => Promise<void>;
}

export const StockMutationModal = React.memo(function StockMutationModal({
  initialType,
  canMutateStock,
  currentRole,
  barangList,
  todayFormatted,
  bottomInset,
  onClose,
  onSubmit,
}: StockMutationModalProps) {
  const [stokModalType, setStokModalType] = useState<'masuk' | 'keluar'>(initialType);
  const [selectedBarangId, setSelectedBarangId] = useState<number>(
    () => barangList[0]?.id ?? 1
  );
  const [jumlahInput, setJumlahInput] = useState<string>('5');
  const [catatanInput, setCatatanInput] = useState<string>(() =>
    initialType === 'masuk' ? 'Pengadaan Stok Baru' : 'Distribusi Unit Lab'
  );

  useEffect(() => {
    setStokModalType(initialType);
    setJumlahInput('5');
    setCatatanInput(initialType === 'masuk' ? 'Pengadaan Stok Baru' : 'Distribusi Unit Lab');
    if (barangList.length > 0) {
      setSelectedBarangId(barangList[0].id);
    }
  }, [initialType, barangList]);

  const selectedBarang = useMemo(
    () => barangList.find((b) => b.id === selectedBarangId) || barangList[0],
    [barangList, selectedBarangId]
  );

  const parsedJumlah = parseInt(jumlahInput, 10) || 0;
  const estimasiStokAkhir = selectedBarang
    ? stokModalType === 'masuk'
      ? selectedBarang.stok + parsedJumlah
      : selectedBarang.stok - parsedJumlah
    : 0;
  const isStokKurang =
    stokModalType === 'keluar' && Boolean(selectedBarang) && parsedJumlah > (selectedBarang?.stok ?? 0);

  const changeJumlah = useCallback((delta: number) => {
    setJumlahInput((prev) => {
      const current = parseInt(prev, 10) || 0;
      return String(Math.max(1, current + delta));
    });
  }, []);

  const handleSave = useCallback(() => {
    if (!selectedBarang) return;
    void onSubmit({
      jenis: stokModalType,
      barang: selectedBarang,
      jumlah: parsedJumlah,
      catatan: catatanInput,
    });
  }, [selectedBarang, onSubmit, stokModalType, parsedJumlah, catatanInput]);

  return (
    <View style={styles.modalBackdrop}>
      <View
        style={[
          styles.transaksiModalContent,
          { paddingBottom: Math.max(bottomInset, 20) },
        ]}
      >
        <View style={styles.sheetHandle} />

        <View style={styles.transaksiModalHeader}>
          <TouchableOpacity style={styles.transaksiCloseBtn} onPress={onClose}>
            <Feather name="arrow-left" size={18} color={UI.colors.text} />
          </TouchableOpacity>
          <Text style={styles.transaksiModalTitle}>Mutasi Stok</Text>
          <View style={{ width: 34 }} />
        </View>

        {!canMutateStock ? (
          <AccessDeniedView
            message="Peran Manajer Operasional hanya memiliki akses monitoring dan persetujuan koreksi stok."
            roleName={currentRole}
            actionLabel="Tutup"
            onAction={onClose}
          />
        ) : (
          <>
            <View style={styles.formTypeSwitch}>
              <TouchableOpacity
                style={[
                  styles.formTypePill,
                  stokModalType === 'masuk' && styles.formTypePillActive,
                ]}
                onPress={() => {
                  setStokModalType('masuk');
                  if (catatanInput === 'Distribusi Unit Lab') {
                    setCatatanInput('Pengadaan Stok Baru');
                  }
                }}
              >
                <Text
                  style={[
                    styles.formTypeText,
                    stokModalType === 'masuk' && styles.formTypeTextActive,
                  ]}
                >
                  Stok Masuk
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.formTypePill,
                  stokModalType === 'keluar' && styles.formTypePillActive,
                ]}
                onPress={() => {
                  setStokModalType('keluar');
                  if (catatanInput === 'Pengadaan Stok Baru') {
                    setCatatanInput('Distribusi Unit Lab');
                  }
                }}
              >
                <Text
                  style={[
                    styles.formTypeText,
                    stokModalType === 'keluar' && styles.formTypeTextActive,
                  ]}
                >
                  Stok Keluar
                </Text>
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} style={{ maxHeight: 410 }}>
              <View style={styles.formSection}>
                <Text style={styles.formSectionLabel}>Pilih Barang *</Text>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.barangScrollPills}
                >
                  {barangList.map((item) => {
                    const isSelected = item.id === selectedBarang?.id;
                    return (
                      <TouchableOpacity
                        key={item.id}
                        style={[
                          styles.barangSelectPill,
                          isSelected && styles.barangSelectPillActive,
                        ]}
                        activeOpacity={0.75}
                        onPress={() => setSelectedBarangId(item.id)}
                      >
                        <Text
                          style={[
                            styles.barangSelectName,
                            isSelected && styles.barangSelectNameActive,
                          ]}
                          numberOfLines={1}
                        >
                          {item.nama_barang}
                        </Text>
                        <Text
                          style={[
                            styles.barangSelectSub,
                            isSelected && styles.barangSelectSubActive,
                          ]}
                        >
                          {item.kode_barang} • Stok: {item.stok} {item.satuan}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </ScrollView>
              </View>

              <View style={styles.formSection}>
                <Text style={styles.formSectionLabel}>
                  {stokModalType === 'masuk' ? 'Jumlah Masuk *' : 'Jumlah Keluar *'}
                </Text>
                <View style={styles.stepperContainer}>
                  <TouchableOpacity
                    style={styles.stepBtn}
                    activeOpacity={0.75}
                    onPress={() => changeJumlah(-1)}
                  >
                    <Feather name="minus" size={17} color={UI.colors.text} />
                  </TouchableOpacity>

                  <TextInput
                    style={styles.qtyInput}
                    keyboardType="number-pad"
                    value={jumlahInput}
                    onChangeText={setJumlahInput}
                    selectTextOnFocus
                  />

                  <TouchableOpacity
                    style={styles.stepBtn}
                    activeOpacity={0.75}
                    onPress={() => changeJumlah(1)}
                  >
                    <Feather name="plus" size={17} color={UI.colors.text} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.quickAddPill}
                    onPress={() => changeJumlah(5)}
                  >
                    <Text style={styles.quickAddText}>+5</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.quickAddPill}
                    onPress={() => changeJumlah(10)}
                  >
                    <Text style={styles.quickAddText}>+10</Text>
                  </TouchableOpacity>
                </View>
              </View>

              <View style={styles.formSection}>
                <Text style={styles.formSectionLabel}>Tanggal</Text>
                <View style={styles.dateReadonlyBox}>
                  <Text style={styles.dateReadonlyText}>{todayFormatted}</Text>
                  <Feather name="calendar" size={16} color={UI.colors.secondary} />
                </View>
              </View>

              <View style={styles.formSection}>
                <Text style={styles.formSectionLabel}>Keterangan</Text>
                <TextInput
                  style={styles.catatanInput}
                  placeholder="Masukkan keterangan (opsional)"
                  placeholderTextColor={UI.colors.muted}
                  value={catatanInput}
                  onChangeText={setCatatanInput}
                />
              </View>

              {selectedBarang ? (
                <View
                  style={[
                    styles.calcPreviewCard,
                    isStokKurang && styles.calcPreviewCardError,
                  ]}
                >
                  <Text style={styles.calcPreviewTitle}>Ringkasan Perubahan Stok</Text>
                  <View style={styles.calcRow}>
                    <Text style={styles.calcLabel}>Barang</Text>
                    <Text style={styles.calcValue} numberOfLines={1}>
                      {selectedBarang.nama_barang}
                    </Text>
                  </View>
                  <View style={styles.calcRow}>
                    <Text style={styles.calcLabel}>Stok Saat Ini</Text>
                    <Text style={styles.calcValue}>
                      {selectedBarang.stok} {selectedBarang.satuan}
                    </Text>
                  </View>
                  <View style={styles.calcRow}>
                    <Text style={styles.calcLabel}>
                      Perubahan ({stokModalType === 'masuk' ? 'Masuk' : 'Keluar'})
                    </Text>
                    <Text
                      style={[
                        styles.calcValue,
                        {
                          color:
                            stokModalType === 'masuk'
                              ? UI.colors.success
                              : UI.colors.dangerDark,
                          fontWeight: '800',
                        },
                      ]}
                    >
                      {stokModalType === 'masuk' ? `+${parsedJumlah}` : `-${parsedJumlah}`}{' '}
                      {selectedBarang.satuan}
                    </Text>
                  </View>
                  <View style={[styles.calcRow, styles.calcRowTotal]}>
                    <Text style={styles.calcTotalLabel}>Estimasi Stok Akhir</Text>
                    <Text
                      style={[
                        styles.calcTotalValue,
                        isStokKurang && { color: UI.colors.dangerDark },
                      ]}
                    >
                      {estimasiStokAkhir} {selectedBarang.satuan}
                    </Text>
                  </View>

                  {isStokKurang ? (
                    <View style={styles.errorWarnBox}>
                      <Feather name="alert-circle" size={14} color={UI.colors.dangerDark} />
                      <Text style={styles.errorWarnText}>
                        Jumlah melebihi stok yang tersedia saat ini.
                      </Text>
                    </View>
                  ) : null}
                </View>
              ) : null}
            </ScrollView>

            <View style={styles.modalActionButtons}>
              <SecondaryOutlineButton
                label="Batal"
                onPress={onClose}
                style={{ flex: 1 }}
              />
              <PrimaryGradientButton
                label="Simpan"
                disabled={isStokKurang}
                onPress={handleSave}
                iconLeft={<Feather name="check" size={16} color="#FFFFFF" />}
                style={{ flex: 2 }}
              />
            </View>
          </>
        )}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  noMarginBottom: { marginBottom: 0 },
  noBorderBottom: { borderBottomWidth: 0 },
  successBgBox: { backgroundColor: UI.colors.successBg },
  dangerBgBox: { backgroundColor: UI.colors.dangerBg },
  successText: { color: UI.colors.success },
  dangerText: { color: UI.colors.dangerDark },
  dangerPill: { backgroundColor: UI.colors.dangerBg, borderColor: UI.colors.dangerBorder },
  warningPill: { backgroundColor: UI.colors.warningBg, borderColor: UI.colors.warningBorder },
  dangerPillText: { color: UI.colors.dangerDark },
  warningPillText: { color: UI.colors.warningDark },

  alertItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: UI.colors.background,
    borderRadius: UI.radius.md,
    padding: 11,
    marginBottom: 8,
    borderWidth: 1,
    borderColor: UI.colors.border,
    gap: 8,
  },
  alertItemBody: { flex: 1 },
  alertItemTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 6,
  },
  alertItemTitle: {
    fontSize: 12.5,
    fontWeight: '700',
    color: UI.colors.text,
    flex: 1,
  },
  statusPillSmall: {
    borderWidth: 1,
    borderRadius: UI.radius.pill,
    paddingHorizontal: 7,
    paddingVertical: 1.5,
  },
  statusPillSmallText: { fontSize: 9.5, fontWeight: '700' },
  alertItemSpecs: { fontSize: 11, color: UI.colors.secondary, marginTop: 3 },
  boldRed: { color: UI.colors.dangerDark, fontWeight: '700' },

  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: UI.colors.borderSubtle,
  },
  activityCircle: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityDetails: { flex: 1, gap: 3 },
  activityTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  activityItemName: { flex: 1, fontSize: 12.5, fontWeight: '700', color: UI.colors.text },
  activityQtyBadge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 7 },
  activityItemDiff: { fontSize: 11, fontWeight: '800' },
  activityBottomLine: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  activityMeta: { flex: 1, fontSize: 10.5, color: UI.colors.secondary },
  activityRemain: { fontSize: 10.5, fontWeight: '600', color: UI.colors.secondary },

  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'flex-end',
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#CBD5E1',
    alignSelf: 'center',
    marginBottom: 10,
  },
  sheetModalContent: {
    backgroundColor: UI.colors.surface,
    backgroundImage: UI.gradients.headerSoft,
    borderTopLeftRadius: UI.radius.sheet,
    borderTopRightRadius: UI.radius.sheet,
    paddingHorizontal: 20,
    paddingTop: 10,
    maxHeight: '90%',
  },
  sheetModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: UI.colors.borderSubtle,
  },
  sheetHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 },
  sheetIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetModalTitle: { fontSize: 16, fontWeight: '800', color: UI.colors.text },
  sheetModalSubtitle: { fontSize: 11.5, color: UI.colors.secondary, marginTop: 1 },
  sheetCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: UI.colors.surface,
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 10,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: UI.colors.borderSubtle,
  },
  mutasiFilterRow: { flexDirection: 'row', gap: 8, marginTop: 12, marginBottom: 8 },
  mutasiFilterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 13,
    borderRadius: UI.radius.pill,
    backgroundColor: UI.colors.surface,
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
  },
  mutasiFilterPillActive: {
    backgroundColor: UI.colors.primary,
    backgroundImage: UI.gradients.primaryBtn,
    borderColor: UI.colors.primary,
  },
  filterDot: { width: 7, height: 7, borderRadius: 3.5 },
  mutasiFilterText: { fontSize: 11.5, fontWeight: '700', color: UI.colors.secondary },
  mutasiFilterTextActive: { color: '#FFFFFF' },
  mutasiFlatList: { maxHeight: 380, marginVertical: 6 },
  emptyMutasiBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 30,
    gap: 8,
  },
  emptyMutasiText: { fontSize: 12.5, color: UI.colors.muted },
  mutasiItemCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 11,
    paddingHorizontal: 12,
    marginBottom: 8,
    backgroundColor: UI.colors.surface,
    borderRadius: UI.radius.md,
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
    gap: 11,
  },
  mutasiTypeBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 2,
  },
  mutasiItemInfo: { flex: 1 },
  mutasiItemHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  mutasiItemName: { fontSize: 13, fontWeight: '700', color: UI.colors.text, flex: 1 },
  mutasiItemQty: { fontSize: 11.5, fontWeight: '800' },
  mutasiItemMetaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
    gap: 6,
  },
  mutasiItemDate: { fontSize: 10.5, color: UI.colors.muted },
  mutasiItemOperator: { fontSize: 10.5, color: UI.colors.secondary, fontWeight: '500' },
  mutasiItemSisa: { fontSize: 11, color: UI.colors.secondary, marginTop: 3 },
  boldDark: { fontWeight: '700', color: UI.colors.text },

  transaksiModalContent: {
    backgroundColor: UI.colors.surface,
    backgroundImage: UI.gradients.headerSoft,
    borderTopLeftRadius: UI.radius.sheet,
    borderTopRightRadius: UI.radius.sheet,
    paddingHorizontal: 20,
    paddingTop: 10,
    maxHeight: '90%',
  },
  transaksiModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  transaksiModalTitle: { fontSize: 16.5, fontWeight: '800', color: UI.colors.text },
  transaksiCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: UI.colors.surface,
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formTypeSwitch: {
    flexDirection: 'row',
    backgroundColor: UI.colors.surface,
    borderRadius: UI.radius.pill,
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
    padding: 4,
    gap: 4,
    marginBottom: 14,
  },
  formTypePill: {
    flex: 1,
    height: 36,
    borderRadius: UI.radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  formTypePillActive: {
    backgroundColor: UI.colors.primary,
    backgroundImage: UI.gradients.primaryBtn,
  },
  formTypeText: { fontSize: 12.5, fontWeight: '700', color: UI.colors.secondary },
  formTypeTextActive: { color: '#FFFFFF' },
  formSection: { marginBottom: 13 },
  formSectionLabel: { fontSize: 12.5, fontWeight: '700', color: UI.colors.text, marginBottom: 7 },
  barangScrollPills: { gap: 8, paddingBottom: 2 },
  barangSelectPill: {
    backgroundColor: UI.colors.surface,
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
    borderRadius: UI.radius.md,
    paddingHorizontal: 12,
    paddingVertical: 9,
    minWidth: 146,
    maxWidth: 185,
  },
  barangSelectPillActive: {
    backgroundColor: UI.colors.primaryLight,
    borderColor: UI.colors.primary,
  },
  barangSelectName: { fontSize: 12, fontWeight: '700', color: UI.colors.text, marginBottom: 2 },
  barangSelectNameActive: { color: UI.colors.primary },
  barangSelectSub: { fontSize: 10.5, color: UI.colors.secondary },
  barangSelectSubActive: { color: UI.colors.primaryDark },
  stepperContainer: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: {
    width: 42,
    height: 42,
    borderRadius: UI.radius.md,
    backgroundColor: UI.colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
  },
  qtyInput: {
    width: 64,
    height: 42,
    backgroundColor: UI.colors.surface,
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
    borderRadius: UI.radius.md,
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '800',
    color: UI.colors.text,
  },
  quickAddPill: {
    backgroundColor: UI.colors.surface,
    borderWidth: 1,
    borderColor: UI.colors.primaryBorder,
    paddingHorizontal: 11,
    paddingVertical: 10,
    borderRadius: UI.radius.md,
  },
  quickAddText: { fontSize: 12, fontWeight: '700', color: UI.colors.primary },
  dateReadonlyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: UI.colors.surface,
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
    borderRadius: UI.radius.md,
    paddingHorizontal: 13,
    height: 42,
  },
  dateReadonlyText: { fontSize: 13, fontWeight: '600', color: UI.colors.text },
  catatanInput: {
    backgroundColor: UI.colors.surface,
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
    borderRadius: UI.radius.md,
    paddingHorizontal: 13,
    height: 44,
    fontSize: 13,
    color: UI.colors.text,
  },
  calcPreviewCard: {
    backgroundColor: UI.colors.surface,
    borderRadius: UI.radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
    marginBottom: 12,
  },
  calcPreviewCardError: {
    backgroundColor: UI.colors.dangerBg,
    borderColor: UI.colors.dangerBorder,
  },
  calcPreviewTitle: { fontSize: 12, fontWeight: '700', color: UI.colors.text, marginBottom: 7 },
  calcRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 3,
    gap: 12,
  },
  calcLabel: { fontSize: 11.5, color: UI.colors.secondary },
  calcValue: {
    fontSize: 11.5,
    fontWeight: '600',
    color: UI.colors.text,
    flexShrink: 1,
    textAlign: 'right',
  },
  calcRowTotal: {
    borderTopWidth: 1,
    borderTopColor: UI.colors.borderSubtle,
    marginTop: 5,
    paddingTop: 7,
  },
  calcTotalLabel: { fontSize: 12.5, fontWeight: '700', color: UI.colors.text },
  calcTotalValue: { fontSize: 13.5, fontWeight: '800', color: UI.colors.primary },
  errorWarnBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 8,
    backgroundColor: UI.colors.surface,
    borderWidth: 1,
    borderColor: UI.colors.dangerBorder,
    padding: 8,
    borderRadius: UI.radius.sm,
  },
  errorWarnText: { fontSize: 11, color: UI.colors.dangerDark, fontWeight: '600' },
  modalActionButtons: {
    flexDirection: 'row',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: UI.colors.borderSubtle,
  },
});
