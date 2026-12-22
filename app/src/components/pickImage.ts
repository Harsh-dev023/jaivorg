import * as ImagePicker from 'expo-image-picker';
import { Alert, Platform } from 'react-native';

export interface Picked {
  uri: string;
  width?: number;
}

/** Camera or gallery. Returns null when the user cancels or refuses permission. */
export async function pickImage(source: 'camera' | 'library'): Promise<Picked | null> {
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.8, exif: false };
  if (source === 'camera' && Platform.OS !== 'web') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Camera permission is needed to take photos.');
      return null;
    }
    const res = await ImagePicker.launchCameraAsync(options);
    return res.canceled ? null : { uri: res.assets[0].uri, width: res.assets[0].width };
  }
  const res = await ImagePicker.launchImageLibraryAsync(options);
  return res.canceled ? null : { uri: res.assets[0].uri, width: res.assets[0].width };
}
