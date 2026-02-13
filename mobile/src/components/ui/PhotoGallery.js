/**
 * Composant PhotoGallery - Affichage et gestion des photos en grille
 * Permet d'afficher, ajouter et supprimer des photos pour les entités du stock
 */

import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Image,
  Modal,
  Dimensions,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Toast from 'react-native-toast-message';

import Icon from './Icon';
import colors from '../../theme/colors';
import typography from '../../theme/typography';
import { spacing, borderRadius, shadows } from '../../theme/spacing';
import {
  getPhotos,
  uploadPhoto,
  deletePhoto,
  getPhotoUrl,
  showImagePickerOptions,
} from '../../utils/photos';

const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

// Configuration de la grille
const NUM_COLUMNS = 3;
const PHOTO_MARGIN = spacing.xs;
const CONTAINER_PADDING = spacing.md;
const PHOTO_SIZE = (screenWidth - (CONTAINER_PADDING * 2) - (PHOTO_MARGIN * (NUM_COLUMNS + 1))) / NUM_COLUMNS;

/**
 * Composant PhotoGallery
 * @param {Object} props
 * @param {string} props.entityType - Type d'entité (ingredient, supplier, batch)
 * @param {string|number} props.entityId - ID de l'entité
 * @param {boolean} props.editable - Permet l'ajout et la suppression de photos
 * @param {Function} props.onPhotosChange - Callback appelé quand les photos changent
 * @param {Object} props.style - Style personnalisé pour le conteneur
 */
const PhotoGallery = ({
  entityType,
  entityId,
  editable = false,
  onPhotosChange,
  style,
}) => {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [selectedPhoto, setSelectedPhoto] = useState(null);
  const [photoUrls, setPhotoUrls] = useState({});

  /**
   * Charge les photos depuis l'API
   */
  const loadPhotos = useCallback(async () => {
    if (!entityType || !entityId) {
      setPhotos([]);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const data = await getPhotos(entityType, entityId);
      setPhotos(data);

      // Construire les URLs complètes pour chaque photo
      const urls = {};
      for (const photo of data) {
        const url = await getPhotoUrl(photo.url || photo.file_path || photo.path);
        urls[photo.id] = url;
      }
      setPhotoUrls(urls);

      if (onPhotosChange) {
        onPhotosChange(data);
      }
    } catch (error) {
      console.error('Erreur chargement photos:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: 'Impossible de charger les photos',
      });
      setPhotos([]);
    } finally {
      setLoading(false);
    }
  }, [entityType, entityId, onPhotosChange]);

  useEffect(() => {
    loadPhotos();
  }, [loadPhotos]);

  /**
   * Gère l'ajout d'une nouvelle photo
   */
  const handleAddPhoto = async () => {
    try {
      const imageUri = await showImagePickerOptions();

      if (!imageUri) return;

      setUploading(true);

      const newPhoto = await uploadPhoto(entityType, entityId, imageUri);

      Toast.show({
        type: 'success',
        text1: 'Photo ajoutee',
      });

      // Recharger les photos
      await loadPhotos();
    } catch (error) {
      console.error('Erreur ajout photo:', error);
      Toast.show({
        type: 'error',
        text1: 'Erreur',
        text2: error.message || 'Impossible d\'ajouter la photo',
      });
    } finally {
      setUploading(false);
    }
  };

  /**
   * Confirme et supprime une photo
   */
  const handleDeletePhoto = (photo) => {
    Alert.alert(
      'Supprimer la photo',
      'Voulez-vous vraiment supprimer cette photo ?',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            try {
              await deletePhoto(photo.id);

              Toast.show({
                type: 'success',
                text1: 'Photo supprimee',
              });

              // Fermer le modal si ouvert
              if (selectedPhoto?.id === photo.id) {
                setSelectedPhoto(null);
              }

              // Recharger les photos
              await loadPhotos();
            } catch (error) {
              console.error('Erreur suppression photo:', error);
              Toast.show({
                type: 'error',
                text1: 'Erreur',
                text2: error.message || 'Impossible de supprimer la photo',
              });
            }
          },
        },
      ]
    );
  };

  /**
   * Affiche une photo en plein écran
   */
  const handlePhotoPress = (photo) => {
    setSelectedPhoto(photo);
  };

  /**
   * Gère le long press sur une photo (suppression si editable)
   */
  const handlePhotoLongPress = (photo) => {
    if (editable) {
      handleDeletePhoto(photo);
    }
  };

  /**
   * Rendu d'une photo dans la grille
   */
  const renderPhotoItem = ({ item: photo, index }) => {
    const photoUrl = photoUrls[photo.id] || photo.url || photo.file_path || photo.path;

    return (
      <TouchableOpacity
        style={styles.photoItem}
        onPress={() => handlePhotoPress(photo)}
        onLongPress={() => handlePhotoLongPress(photo)}
        activeOpacity={0.8}
        delayLongPress={500}
      >
        <Image
          source={{ uri: photoUrl }}
          style={styles.photoImage}
          resizeMode="cover"
        />

        {/* Badge de suppression sur hover/long press (indicateur visuel) */}
        {editable && (
          <View style={styles.deleteIndicator}>
            <Icon name="trash2" size={10} color={colors.textWhite} />
          </View>
        )}
      </TouchableOpacity>
    );
  };

  /**
   * Rendu du bouton d'ajout de photo
   */
  const renderAddButton = () => {
    if (!editable) return null;

    return (
      <TouchableOpacity
        style={styles.addButton}
        onPress={handleAddPhoto}
        disabled={uploading}
        activeOpacity={0.7}
      >
        {uploading ? (
          <ActivityIndicator size="small" color={colors.accent} />
        ) : (
          <>
            <View style={styles.addIconContainer}>
              <Icon name="plus" size={24} color={colors.accent} />
            </View>
            <Text style={styles.addButtonText}>Ajouter</Text>
          </>
        )}
      </TouchableOpacity>
    );
  };

  /**
   * Rendu du contenu de la galerie (grille + bouton ajout)
   */
  const renderGalleryContent = () => {
    // Combiner le bouton d'ajout avec les photos
    const dataWithAddButton = editable ? [{ isAddButton: true }, ...photos] : photos;

    return (
      <FlatList
        data={dataWithAddButton}
        renderItem={({ item, index }) => {
          if (item.isAddButton) {
            return renderAddButton();
          }
          return renderPhotoItem({ item, index: index - (editable ? 1 : 0) });
        }}
        keyExtractor={(item, index) => item.isAddButton ? 'add-button' : String(item.id || index)}
        numColumns={NUM_COLUMNS}
        contentContainerStyle={styles.gridContent}
        showsVerticalScrollIndicator={false}
        scrollEnabled={false}
      />
    );
  };

  /**
   * Rendu du modal plein écran
   */
  const renderFullscreenModal = () => {
    if (!selectedPhoto) return null;

    const photoUrl = photoUrls[selectedPhoto.id] || selectedPhoto.url || selectedPhoto.file_path || selectedPhoto.path;

    return (
      <Modal
        visible={!!selectedPhoto}
        animationType="fade"
        transparent={true}
        onRequestClose={() => setSelectedPhoto(null)}
      >
        <View style={styles.modalOverlay}>
          <SafeAreaView style={styles.modalContainer}>
            {/* Header du modal */}
            <View style={styles.modalHeader}>
              <TouchableOpacity
                style={styles.modalCloseButton}
                onPress={() => setSelectedPhoto(null)}
              >
                <Icon name="x" size={28} color={colors.textWhite} />
              </TouchableOpacity>

              {editable && (
                <TouchableOpacity
                  style={styles.modalDeleteButton}
                  onPress={() => handleDeletePhoto(selectedPhoto)}
                >
                  <Icon name="trash2" size={24} color={colors.error} />
                </TouchableOpacity>
              )}
            </View>

            {/* Image plein écran */}
            <View style={styles.modalImageContainer}>
              <Image
                source={{ uri: photoUrl }}
                style={styles.modalImage}
                resizeMode="contain"
              />
            </View>

            {/* Informations photo (optionnel) */}
            {selectedPhoto.created_at && (
              <View style={styles.modalInfo}>
                <Icon name="calendar" size={14} color={colors.textWhite} />
                <Text style={styles.modalInfoText}>
                  {new Date(selectedPhoto.created_at).toLocaleDateString('fr-FR', {
                    day: '2-digit',
                    month: 'long',
                    year: 'numeric',
                  })}
                </Text>
              </View>
            )}
          </SafeAreaView>
        </View>
      </Modal>
    );
  };

  // Affichage du chargement
  if (loading) {
    return (
      <View style={[styles.container, styles.loadingContainer, style]}>
        <ActivityIndicator size="small" color={colors.accent} />
        <Text style={styles.loadingText}>Chargement des photos...</Text>
      </View>
    );
  }

  // Affichage si pas de photos et non editable
  if (photos.length === 0 && !editable) {
    return (
      <View style={[styles.container, styles.emptyContainer, style]}>
        <View style={styles.emptyIconContainer}>
          <Icon name="image" size={24} color={colors.textMuted} />
        </View>
        <Text style={styles.emptyText}>Aucune photo</Text>
      </View>
    );
  }

  return (
    <View style={[styles.container, style]}>
      {/* Titre de la section */}
      <View style={styles.header}>
        <Icon name="image" size={18} color={colors.textSecondary} />
        <Text style={styles.headerTitle}>
          Photos {photos.length > 0 ? `(${photos.length})` : ''}
        </Text>
      </View>

      {/* Grille de photos */}
      {renderGalleryContent()}

      {/* Indication long press pour suppression */}
      {editable && photos.length > 0 && (
        <Text style={styles.hintText}>
          Appui long sur une photo pour la supprimer
        </Text>
      )}

      {/* Modal plein écran */}
      {renderFullscreenModal()}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: borderRadius.lg,
    padding: spacing.md,
    ...shadows.sm,
  },
  loadingContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  loadingText: {
    ...typography.body2,
    color: colors.textSecondary,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
  },
  emptyIconContainer: {
    width: 48,
    height: 48,
    borderRadius: borderRadius.round,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  emptyText: {
    ...typography.body2,
    color: colors.textMuted,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  headerTitle: {
    ...typography.body1,
    color: colors.textPrimary,
    fontWeight: '600',
  },
  gridContent: {
    gap: PHOTO_MARGIN,
  },
  photoItem: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    borderRadius: borderRadius.md,
    overflow: 'hidden',
    marginRight: PHOTO_MARGIN,
    marginBottom: PHOTO_MARGIN,
    backgroundColor: colors.background,
    position: 'relative',
  },
  photoImage: {
    width: '100%',
    height: '100%',
  },
  deleteIndicator: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 20,
    height: 20,
    borderRadius: borderRadius.round,
    backgroundColor: 'rgba(0,0,0,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  addButton: {
    width: PHOTO_SIZE,
    height: PHOTO_SIZE,
    borderRadius: borderRadius.md,
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.border,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: PHOTO_MARGIN,
    marginBottom: PHOTO_MARGIN,
  },
  addIconContainer: {
    width: 40,
    height: 40,
    borderRadius: borderRadius.round,
    backgroundColor: colors.accentBg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  addButtonText: {
    ...typography.caption,
    color: colors.textSecondary,
    fontWeight: '600',
  },
  hintText: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: 'center',
    marginTop: spacing.sm,
    fontStyle: 'italic',
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
  },
  modalContainer: {
    flex: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  modalCloseButton: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.round,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDeleteButton: {
    width: 44,
    height: 44,
    borderRadius: borderRadius.round,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalImageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  modalImage: {
    width: screenWidth - spacing.md * 2,
    height: screenHeight * 0.7,
  },
  modalInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.lg,
  },
  modalInfoText: {
    ...typography.body2,
    color: colors.textWhite,
  },
});

export default PhotoGallery;
