import AsyncStorage from '@react-native-async-storage/async-storage';
import { createProfileService } from '../../features/profile';
import { createKeyValueProfileRepository } from '../../infrastructure/profile/KeyValueProfileRepository';

export const profileService = createProfileService(createKeyValueProfileRepository(AsyncStorage, __DEV__ ? 'developmentDemo' : 'real'));
