import * as React from 'react';

export const getReactActivity = () => {
  const { Activity } = React as typeof React & {
    Activity?: React.ComponentType<{ mode: 'hidden' | 'visible'; children?: React.ReactNode }>;
  };

  return Activity;
};
