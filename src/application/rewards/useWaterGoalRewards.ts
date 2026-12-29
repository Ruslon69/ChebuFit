import { useEffect } from 'react';
import { AppState } from 'react-native';
import { waterService } from '../water/water';
import { orangeWalletService } from './orangeWallet';
import { useRewardFeedback } from './RewardFeedbackProvider';
import { createWaterGoalRewardRecovery } from './waterGoalRewards';

const recover = createWaterGoalRewardRecovery(waterService, orangeWalletService);

export function WaterGoalRewardRuntime() {
  const { show } = useRewardFeedback();
  useEffect(() => {
    let mounted = true;
    const deliver = () => {
      void recover(notice => { if (mounted) show(notice); }).then(recovered => {
        if (!recovered && __DEV__) console.warn('[Orange wallet] Could not finish recovering water goal rewards.');
      });
    };
    const unsubscribe = waterService.subscribeToGoalCrossings(deliver);
    const foreground = AppState.addEventListener('change', state => { if (state === 'active') deliver(); });
    deliver();
    return () => { mounted = false; unsubscribe(); foreground.remove(); };
  }, [show]);
  return null;
}
