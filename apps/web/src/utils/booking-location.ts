// Local development uses a visible, fixed test location; production always uses device GPS.
export const simulatedBookingLocation = import.meta.env.DEV
  ? { lat: 10.030595, lng: 105.768795, label: 'ĐH Cần Thơ · GPS mô phỏng' }
  : null;
