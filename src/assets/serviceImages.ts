import { ImageSourcePropType } from 'react-native';

export const BrandLogo3D: ImageSourcePropType = require('../../assets/images/doorbelldost_3d_logo.png');
export const LoginIllustration: ImageSourcePropType = require('../../assets/images/login_illustration.png');
export const HeroHelperMale3D: ImageSourcePropType = require('../../assets/images/hero_helper_male_3d.png');
export const HeroImage: ImageSourcePropType = HeroHelperMale3D;

export const Ui3dIcons = {
  schedule: require('../../assets/images/icon_3d_schedule.jpg') as ImageSourcePropType,
  recurring: require('../../assets/images/icon_3d_recurring.jpg') as ImageSourcePropType,
  wallet: require('../../assets/images/icon_3d_wallet.jpg') as ImageSourcePropType,
  gift: require('../../assets/images/icon_3d_gift.png') as ImageSourcePropType,
};

export const ServiceImages: Record<string, ImageSourcePropType> = {
  hourly_service: HeroHelperMale3D,
  bathroom: require('../../assets/images/svc_bathroom.jpg'),
  fridge: require('../../assets/images/svc_fridge.jpg'),
  packing: require('../../assets/images/svc_packing.png'),
  utensils: require('../../assets/images/svc_utensils.jpg'),
  kitchen_prep: require('../../assets/images/svc_kitchen_prep.jpg'),
  dusting: require('../../assets/images/svc_dusting.jpg'),
  sweeping_mopping: require('../../assets/images/svc_sweeping_mopping.jpg'),
  kitchen_clean: require('../../assets/images/svc_kitchen_clean.jpg'),
  laundry_folding: require('../../assets/images/svc_laundry.jpg'),
  balcony_window: require('../../assets/images/svc_balcony_window.jpg'),
  fan_staircase: require('../../assets/images/svc_fan_staircase.png'),
};
