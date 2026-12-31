let isUnderWay = false;

/** Set while the member signs out, so the session that then ends is not taken for a lost one. */
export const setSigningOut = (value: boolean) => {
  isUnderWay = value;
};

export const isSigningOut = () => isUnderWay;
