import { useState } from 'react';

import { deviceRegion } from '@/components/subscription-form/device';
import { SubscriptionFormRoute } from '@/components/subscription-form/form-route';
import { emptyFormValues, toCreateInput } from '@/domain/subscription-form';
import { getLocalDb } from '@/state/db/client';
import { createSubscription } from '@/state/db/subscriptions';

export default function AddScreen() {
  const [region] = useState(deviceRegion);
  return (
    <SubscriptionFormRoute
      initialValues={emptyFormValues(region === 'US' ? 'USD' : 'CAD')}
      region={region}
      write={(values) => void createSubscription(getLocalDb(), toCreateInput(values))}
      saved="added"
    />
  );
}
