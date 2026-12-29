import { useEffect } from 'react';
import { AppState } from 'react-native';
import { nutritionService } from '../nutrition/nutrition';
import { createFoodEntryRewardRecovery } from './foodEntryRewards';
import { orangeWalletService } from './orangeWallet';
import { useRewardFeedback } from './RewardFeedbackProvider';

const recover = createFoodEntryRewardRecovery(nutritionService, orangeWalletService);

export function FoodEntryRewardRuntime() {
  const { show } = useRewardFeedback();
  useEffect(() => {
    let mounted = true;
    const deliver = () => {
      void recover(notice => { if (mounted) show(notice); }).then(recovered => {
        if (!recovered && __DEV__) console.warn('[Orange wallet] Could not finish recovering food entry rewards.');
      });
    };
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') deliver(); });
    deliver();
    return () => { mounted = false; foreground.remove(); };
  }, [show]);
  return null;
}
