import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import React, { useCallback } from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import { cardShadow, UI } from '../constants/uiTokens';
import { Barang } from '../types';

export const formatRupiah = (num: number): string => {
  return 'Rp ' + Number(num).toLocaleString('id-ID');
};

interface CategoryPillItemProps {
  category: string;
  isSelected: boolean;
  onSelect: (category: string) => void;
}

export const CategoryPillItem = React.memo(function CategoryPillItem({
  category,
  isSelected,
  onSelect,
}: CategoryPillItemProps) {
  const handlePress = useCallback(() => {
    onSelect(category);
  }, [category, onSelect]);

  return (
    <TouchableOpacity
      style={[styles.categoryPill, isSelected && styles.categoryPillActive]}
      activeOpacity={0.78}
      onPress={handlePress}
    >
      <Text style={[styles.categoryPillText, isSelected && styles.categoryPillTextActive]}>
        {category}
      </Text>
    </TouchableOpacity>
  );
});

interface BarangCardItemProps {
  item: Barang;
  onPress: (item: Barang) => void;
}

export const BarangCardItem = React.memo(function BarangCardItem({
  item,
  onPress,
}: BarangCardItemProps) {
  const isHabis = item.status_stok === 'Habis';
  const isMenipis = item.status_stok === 'Menipis';

  const badgeText = isHabis
    ? UI.colors.dangerDark
    : isMenipis
    ? UI.colors.warningDark
    : UI.colors.success;
  const dotColor = isHabis
    ? UI.colors.danger
    : isMenipis
    ? UI.colors.warning
    : UI.colors.success;

  const handlePress = useCallback(() => {
    onPress(item);
  }, [item, onPress]);

  return (
    <TouchableOpacity style={styles.card} activeOpacity={0.82} onPress={handlePress}>
      <View style={styles.cardMainRow}>
        <View style={styles.productImageWrapper}>
          {item.gambar ? (
            <Image
              source={{ uri: item.gambar }}
              style={styles.productImage}
              contentFit="cover"
              cachePolicy="memory-disk"
              transition={120}
            />
          ) : (
            <View style={styles.productImagePlaceholder}>
              <Feather name="box" size={22} color={UI.colors.muted} />
            </View>
          )}
        </View>

        <View style={styles.cardContentRight}>
          <View style={styles.cardTopMetaRow}>
            <View style={styles.codePill}>
              <Text style={styles.codePillText}>{item.kode_barang}</Text>
            </View>
            <View style={styles.katPill}>
              <Text style={styles.katPillText} numberOfLines={1}>
                {item.kategori}
              </Text>
            </View>
          </View>

          <Text style={styles.cardTitle} numberOfLines={2}>
            {item.nama_barang}
          </Text>

          <View style={styles.statusInlineRow}>
            <View style={[styles.statusDot, { backgroundColor: dotColor }]} />
            <Text style={[styles.statusText, { color: badgeText }]}>{item.status_stok}</Text>
            <Text style={styles.metaDotSep}>•</Text>
            <Feather name="map-pin" size={11} color={UI.colors.secondary} />
            <Text style={styles.metaLocationText} numberOfLines={1}>
              {item.lokasi_rak}
            </Text>
          </View>

          <View style={styles.cardFooterRow}>
            <Text
              style={[
                styles.stokValue,
                isHabis && styles.stokRed,
                isMenipis && styles.stokOrange,
              ]}
            >
              Stok: {item.stok} {item.satuan}
            </Text>
            <Text style={styles.priceValue}>{formatRupiah(item.harga_jual)}</Text>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
});

const styles = StyleSheet.create({
  categoryPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: UI.radius.pill,
    backgroundColor: UI.colors.surface,
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
  },
  categoryPillActive: {
    backgroundColor: UI.colors.primary,
    backgroundImage: UI.gradients.primaryBtn,
    borderColor: UI.colors.primary,
  },
  categoryPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: UI.colors.secondary,
  },
  categoryPillTextActive: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  card: {
    backgroundColor: UI.colors.surface,
    borderRadius: UI.radius.lg,
    padding: 12,
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
    ...cardShadow,
  },
  cardMainRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  productImageWrapper: {
    width: 74,
    height: 74,
    borderRadius: UI.radius.md,
    backgroundColor: UI.colors.background,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: UI.colors.borderSoft,
  },
  productImage: {
    width: '100%',
    height: '100%',
  },
  productImagePlaceholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardContentRight: {
    flex: 1,
    gap: 4,
  },
  cardTopMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  codePill: {
    backgroundColor: UI.colors.primaryLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
  },
  codePillText: {
    fontSize: 10,
    fontWeight: '700',
    color: UI.colors.primary,
    fontFamily: UI.font.mono,
  },
  katPill: {
    backgroundColor: UI.colors.surfaceMuted,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    flexShrink: 1,
  },
  katPillText: {
    fontSize: 10,
    fontWeight: '600',
    color: UI.colors.secondary,
  },
  cardTitle: {
    fontSize: 13.5,
    fontWeight: '700',
    color: UI.colors.text,
    lineHeight: 18,
  },
  statusInlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 3.5,
  },
  statusText: {
    fontSize: 10.5,
    fontWeight: '700',
  },
  metaDotSep: {
    fontSize: 10,
    color: UI.colors.muted,
  },
  metaLocationText: {
    fontSize: 10.5,
    color: UI.colors.secondary,
    fontWeight: '500',
    flex: 1,
  },
  cardFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 2,
  },
  stokValue: {
    fontSize: 11.5,
    fontWeight: '700',
    color: UI.colors.text,
  },
  stokRed: {
    color: UI.colors.dangerDark,
  },
  stokOrange: {
    color: UI.colors.warningDark,
  },
  priceValue: {
    fontSize: 13.5,
    fontWeight: '800',
    color: UI.colors.primary,
  },
});
