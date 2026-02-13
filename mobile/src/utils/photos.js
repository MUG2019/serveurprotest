/**
 * Utilitaires pour la gestion des photos du stock
 * Upload, récupération et suppression via l'API
 */

import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';
import { fetchFromServer, getServerUrl, getAuthToken } from './api';

/**
 * Types d'entités supportés pour les photos
 */
export const ENTITY_TYPES = {
  INGREDIENT: 'ingredient',
  SUPPLIER: 'supplier',
  BATCH: 'batch',
};

/**
 * Demande les permissions pour accéder à la galerie photos
 * @returns {Promise<boolean>} True si les permissions sont accordées
 */
export const requestMediaLibraryPermission = async () => {
  const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (status !== 'granted') {
    Alert.alert(
      'Permission requise',
      'L\'accès à la galerie est nécessaire pour ajouter une photo.',
      [{ text: 'OK' }]
    );
    return false;
  }

  return true;
};

/**
 * Demande les permissions pour accéder à la caméra
 * @returns {Promise<boolean>} True si les permissions sont accordées
 */
export const requestCameraPermission = async () => {
  const { status } = await ImagePicker.requestCameraPermissionsAsync();

  if (status !== 'granted') {
    Alert.alert(
      'Permission requise',
      'L\'accès à la caméra est nécessaire pour prendre une photo.',
      [{ text: 'OK' }]
    );
    return false;
  }

  return true;
};

/**
 * Ouvre le sélecteur d'images de la galerie
 * @returns {Promise<string|null>} URI de l'image sélectionnée ou null si annulé
 */
export const pickImageFromGallery = async () => {
  const hasPermission = await requestMediaLibraryPermission();
  if (!hasPermission) return null;

  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ImagePicker.MediaTypeOptions.Images,
    allowsEditing: true,
    aspect: [4, 3],
    quality: 0.8,
  });

  if (!result.canceled && result.assets[0]) {
    return result.assets[0].uri;
  }

  return null;
};

/**
 * Ouvre la caméra pour prendre une photo
 * @returns {Promise<string|null>} URI de la photo prise ou null si annulé
 */
export const takePhotoWithCamera = async () => {
  const hasPermission = await requestCameraPermission();
  if (!hasPermission) return null;

  const result = await ImagePicker.launchCameraAsync({
    allowsEditing: true,
    aspect: [4, 3],
    quality: 0.8,
  });

  if (!result.canceled && result.assets[0]) {
    return result.assets[0].uri;
  }

  return null;
};

/**
 * Affiche un menu pour choisir la source de l'image (galerie ou caméra)
 * @returns {Promise<string|null>} URI de l'image ou null si annulé
 */
export const showImagePickerOptions = () => {
  return new Promise((resolve) => {
    Alert.alert(
      'Ajouter une photo',
      'Choisissez la source de l\'image',
      [
        { text: 'Annuler', style: 'cancel', onPress: () => resolve(null) },
        {
          text: 'Galerie',
          onPress: async () => {
            const uri = await pickImageFromGallery();
            resolve(uri);
          }
        },
        {
          text: 'Caméra',
          onPress: async () => {
            const uri = await takePhotoWithCamera();
            resolve(uri);
          }
        },
      ]
    );
  });
};

/**
 * Upload une photo vers le serveur
 * @param {string} entityType - Type d'entité (ingredient, supplier, batch)
 * @param {string|number} entityId - ID de l'entité
 * @param {string} imageUri - URI locale de l'image
 * @returns {Promise<Object>} Données de la photo créée
 * @throws {Error} Si l'upload échoue
 */
export const uploadPhoto = async (entityType, entityId, imageUri) => {
  if (!entityType || !entityId || !imageUri) {
    throw new Error('entityType, entityId et imageUri sont requis');
  }

  // Valider le type d'entité
  const validTypes = Object.values(ENTITY_TYPES);
  if (!validTypes.includes(entityType)) {
    throw new Error(`Type d'entité invalide: ${entityType}. Types valides: ${validTypes.join(', ')}`);
  }

  try {
    const baseUrl = await getServerUrl();
    const token = await getAuthToken();

    // Créer le FormData pour l'upload multipart
    const formData = new FormData();
    formData.append('entity_type', entityType);
    formData.append('entity_id', String(entityId));

    // Extraire le nom du fichier et le type MIME
    const uriParts = imageUri.split('/');
    const fileName = uriParts[uriParts.length - 1];
    const fileExtension = fileName.split('.').pop()?.toLowerCase() || 'jpg';

    // Déterminer le type MIME
    let mimeType = 'image/jpeg';
    if (fileExtension === 'png') {
      mimeType = 'image/png';
    } else if (fileExtension === 'gif') {
      mimeType = 'image/gif';
    } else if (fileExtension === 'webp') {
      mimeType = 'image/webp';
    }

    // Ajouter le fichier au FormData
    formData.append('file', {
      uri: Platform.OS === 'ios' ? imageUri.replace('file://', '') : imageUri,
      name: fileName || `photo_${Date.now()}.${fileExtension}`,
      type: mimeType,
    });

    // Effectuer la requête avec les bons headers pour multipart/form-data
    const response = await fetch(`${baseUrl}/api/stock/photos`, {
      method: 'POST',
      headers: {
        'Authorization': token ? `Bearer ${token}` : '',
        // NE PAS définir Content-Type manuellement pour multipart/form-data
        // fetch le définira automatiquement avec le boundary
      },
      body: formData,
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || errorData.message || `Erreur HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!data.success) {
      throw new Error(data.error || 'Erreur lors de l\'upload');
    }

    return data.photo || data.data || data;
  } catch (error) {
    console.error('Erreur upload photo:', error);
    throw error;
  }
};

/**
 * Récupère les photos d'une entité
 * @param {string} entityType - Type d'entité (ingredient, supplier, batch)
 * @param {string|number} entityId - ID de l'entité
 * @returns {Promise<Array>} Liste des photos
 * @throws {Error} Si la récupération échoue
 */
export const getPhotos = async (entityType, entityId) => {
  if (!entityType || !entityId) {
    throw new Error('entityType et entityId sont requis');
  }

  // Valider le type d'entité
  const validTypes = Object.values(ENTITY_TYPES);
  if (!validTypes.includes(entityType)) {
    throw new Error(`Type d'entité invalide: ${entityType}. Types valides: ${validTypes.join(', ')}`);
  }

  try {
    const response = await fetchFromServer(`/api/stock/photos/${entityType}/${entityId}`);

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || errorData.message || `Erreur HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!data.success) {
      throw new Error(data.error || 'Erreur lors de la récupération des photos');
    }

    return data.photos || data.data || [];
  } catch (error) {
    console.error('Erreur récupération photos:', error);
    throw error;
  }
};

/**
 * Supprime une photo
 * @param {string|number} photoId - ID de la photo à supprimer
 * @returns {Promise<boolean>} True si la suppression a réussi
 * @throws {Error} Si la suppression échoue
 */
export const deletePhoto = async (photoId) => {
  if (!photoId) {
    throw new Error('photoId est requis');
  }

  try {
    const response = await fetchFromServer(`/api/stock/photos/${photoId}`, {
      method: 'DELETE',
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || errorData.message || `Erreur HTTP ${response.status}`);
    }

    const data = await response.json();

    if (!data.success) {
      throw new Error(data.error || 'Erreur lors de la suppression');
    }

    return true;
  } catch (error) {
    console.error('Erreur suppression photo:', error);
    throw error;
  }
};

/**
 * Construit l'URL complète d'une photo
 * @param {string} photoPath - Chemin relatif de la photo
 * @returns {Promise<string>} URL complète de la photo
 */
export const getPhotoUrl = async (photoPath) => {
  if (!photoPath) return null;

  // Si c'est déjà une URL complète, la retourner telle quelle
  if (photoPath.startsWith('http://') || photoPath.startsWith('https://')) {
    return photoPath;
  }

  // Si c'est un data URI (base64), le retourner tel quel
  if (photoPath.startsWith('data:')) {
    return photoPath;
  }

  // Sinon, construire l'URL complète avec le serveur
  const baseUrl = await getServerUrl();
  const path = photoPath.startsWith('/') ? photoPath : `/${photoPath}`;
  return `${baseUrl}${path}`;
};

export default {
  ENTITY_TYPES,
  uploadPhoto,
  getPhotos,
  deletePhoto,
  getPhotoUrl,
  pickImageFromGallery,
  takePhotoWithCamera,
  showImagePickerOptions,
  requestMediaLibraryPermission,
  requestCameraPermission,
};
