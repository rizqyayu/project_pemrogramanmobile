import { Feather } from '@expo/vector-icons';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { cardShadow, UI } from '../constants/uiTokens';
import { TransaksiStok } from '../types';

interface TransaksiCardItemProps {
  item: TransaksiStok;
}

export const TransaksiCardItem = React.memo(function TransaksiCardItem({
  item,
}: TransaksiCardItemProps) {
  const isMasuk = item.jenis === 'masuk';
  const isKoreksi = item.jenis === 'koreksi';
  const badgeColor = isMasuk
    ? UI.colors.success
    : isKoreksi
    ? UI.colors.warning
    : UI.colors.danger;
  const badgeBg = isMasuk ? '#dcfce7' : isKoreksi ? '#fef9c3' : '#fee2e2';
  const icon = isMasuk ? 'arrow-down-circle' : isKoreksi ? 'refresh-cw' : 'arrow-up-circle';
  const sign = isMasuk ? '+' : isKoreksi ? '±' : '-';

  return (
    <View style={styles.trxCard}>
      <View style={styles.trxIconWrap}>
        <Feather name={icon as any} size={22} color={badgeColor} />
      </View>
      <View style={styles.trxContent}>
        <View style={styles.trxTopRow}>
          <Text style={styles.trxNamaBarang} numberOfLines={1}>
            {item.nama_barang}
          </Text>
          <View style={[styles.jenisBadge, { backgroundColor: badgeBg }]}>
            <Text style={[styles.jenisBadgeText, { color: badgeColor }]}>
              {isMasuk ? 'Masuk' : isKoreksi ? 'Koreksi' : 'Keluar'}
            </Text>
          </View>
        </View>
        <View style={styles.trxMetaRow}>
          <Text style={styles.trxJumlah}>
            {sign}
            {item.jumlah} {item.satuan}
          </Text>
          <Text style={styles.trxDot}>·</Text>
          <Text style={styles.trxSisa}>Sisa: {item.sisa_stok}</Text>
        </View>
        <View style={styles.trxFooterRow}>
          <Feather name="user" size={11} color={UI.colors.muted} />
          <Text style={styles.trxOperator} numberOfLines={1}>
            {item.operator}
          </Text>
          <Text style={styles.trxDot}>·</Text>
          <Feather name="clock" size={11} color={UI.colors.muted} />
          <Text style={styles.trxTanggal}>{item.tanggal}</Text>
        </View>
        {item.catatan ? (
          <Text style={styles.trxCatatan} numberOfLines={1}>
            📝 {item.catatan}
          </Text>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  trxCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
    alignItems: 'flex-start',
    gap: 12,
    ...cardShadow,
  },
  trxIconWrap: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: '#f8fafc',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  trxContent: { flex: 1 },
  trxTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 3,
  },
  trxNamaBarang: {
    fontSize: 13.5,
    fontWeight: '700',
    color: UI.colors.text,
    flex: 1,
    marginRight: 8,
  },
  jenisBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  jenisBadgeText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  trxMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 3,
  },
  trxJumlah: {
    fontSize: 13,
    fontWeight: '700',
    color: UI.colors.text,
  },
  trxDot: { fontSize: 12, color: UI.colors.muted },
  trxSisa: { fontSize: 12, color: UI.colors.secondary },
  trxFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  trxOperator: {
    fontSize: 11,
    color: UI.colors.secondary,
    maxWidth: 100,
  },
  trxTanggal: { fontSize: 11, color: UI.colors.muted },
  trxCatatan: {
    fontSize: 11,
    color: UI.colors.muted,
    marginTop: 3,
    fontStyle: 'italic',
  },
});
