import {
  IoAdd,
  IoEllipseOutline,
  IoAddCircleOutline,
  IoAddOutline,
  IoAlarmOutline,
  IoAlertCircle,
  IoAlertCircleOutline,
  IoArrowBack,
  IoArrowBackOutline,
  IoArrowForward,
  IoArrowRedoOutline,
  IoAtOutline,
  IoCalendarOutline,
  IoCallOutline,
  IoCheckbox,
  IoCheckboxOutline,
  IoCheckmark,
  IoCheckmarkCircle,
  IoCheckmarkCircleOutline,
  IoCheckmarkDone,
  IoCheckmarkDoneCircle,
  IoCheckmarkDoneCircleOutline,
  IoCheckmarkDoneOutline,
  IoCheckmarkSharp,
  IoChevronBack,
  IoChevronDown,
  IoChevronDownOutline,
  IoChevronForward,
  IoChevronForwardOutline,
  IoChevronUp,
  IoChevronUpOutline,
  IoClipboardOutline,
  IoClose,
  IoCloseCircle,
  IoCloseCircleOutline,
  IoCloseOutline,
  IoCloudOfflineOutline,
  IoCloudUploadOutline,
  IoCreateOutline,
  IoDocumentTextOutline,
  IoExpandOutline,
  IoEyeOffOutline,
  IoEyeOutline,
  IoFileTrayOutline,
  IoGridOutline,
  IoHandLeftOutline,
  IoHome,
  IoHomeOutline,
  IoInformationCircleOutline,
  IoListOutline,
  IoLocation,
  IoLocationOutline,
  IoLockClosedOutline,
  IoLogOutOutline,
  IoMailOutline,
  IoMapOutline,
  IoMenu,
  IoMoonOutline,
  IoNavigate,
  IoNavigateCircleOutline,
  IoNavigateOutline,
  IoNotificationsOffOutline,
  IoNotificationsOutline,
  IoPaperPlane,
  IoPaperPlaneOutline,
  IoPeople,
  IoPeopleCircleOutline,
  IoPeopleOutline,
  IoPersonAdd,
  IoPersonAddOutline,
  IoPersonCircleOutline,
  IoPersonOutline,
  IoPhonePortraitOutline,
  IoPinOutline,
  IoRadioOutline,
  IoRefresh,
  IoRibbon,
  IoSearch,
  IoSearchOutline,
  IoSettings,
  IoSettingsOutline,
  IoSunnyOutline,
  IoSwapHorizontalOutline,
  IoTime,
  IoTimeOutline,
  IoTrashOutline,
  IoWalkOutline,
  IoWarningOutline,
} from 'react-icons/io5';

/**
 * `@react-native-vector-icons/ionicons` -> `react-icons/io5` shim.
 *
 * The RN screens use ~90 distinct Ionicon names in kebab-case
 * ('time-outline', 'checkmark-circle', 'person-add'). react-icons exposes the
 * same Ionicons 5 set in PascalCase with an `Io` prefix ('IoTimeOutline').
 *
 * The map below is generated from every icon name that appears in the ported
 * source. It is an explicit table rather than a runtime `import * as Io5`
 * lookup so that the bundler can tree-shake the other ~1,300 Ionicons out of
 * the build (that alone cut ~900 kB from the JS bundle).
 *
 * A handful of names in the RN source are not real Ionicons - they were typos
 * or invented ('checkmark-bold', 'double-checkmark', 'checkmark-seal'). React
 * Native rendered a blank glyph for those; here they resolve to the closest
 * real icon so something sensible is shown.
 *
 * Props mirror the RN component exactly: <Icon name size color />, so ported
 * JSX needs no edits.
 */
const ICONS = {
  'add': IoAdd,
  'add-circle-outline': IoAddCircleOutline,
  'add-outline': IoAddOutline,
  'alarm-outline': IoAlarmOutline,
  'alert-circle': IoAlertCircle,
  'alert-circle-outline': IoAlertCircleOutline,
  'arrow-back': IoArrowBack,
  'arrow-back-outline': IoArrowBackOutline,
  'arrow-forward': IoArrowForward,
  'arrow-redo-outline': IoArrowRedoOutline,
  'at-outline': IoAtOutline,
  'calendar-outline': IoCalendarOutline,
  'call-outline': IoCallOutline,
  'checkbox': IoCheckbox,
  'checkbox-outline': IoCheckboxOutline,
  'checkmark': IoCheckmark,
  'checkmark-bold': IoCheckmark,
  'checkmark-circle': IoCheckmarkCircle,
  'checkmark-circle-outline': IoCheckmarkCircleOutline,
  'checkmark-done': IoCheckmarkDone,
  'checkmark-done-circle': IoCheckmarkDoneCircle,
  'checkmark-done-circle-outline': IoCheckmarkDoneCircleOutline,
  'checkmark-done-outline': IoCheckmarkDoneOutline,
  'checkmark-seal': IoRibbon,
  'checkmark-sharp': IoCheckmarkSharp,
  'chevron-back': IoChevronBack,
  'chevron-down': IoChevronDown,
  'chevron-down-outline': IoChevronDownOutline,
  'chevron-forward': IoChevronForward,
  'chevron-forward-outline': IoChevronForwardOutline,
  'chevron-up': IoChevronUp,
  'chevron-up-outline': IoChevronUpOutline,
  'clipboard-outline': IoClipboardOutline,
  'close': IoClose,
  'close-circle': IoCloseCircle,
  'close-circle-outline': IoCloseCircleOutline,
  'close-outline': IoCloseOutline,
  'cloud-offline-outline': IoCloudOfflineOutline,
  'cloud-upload-outline': IoCloudUploadOutline,
  'create-outline': IoCreateOutline,
  'document-text-outline': IoDocumentTextOutline,
  'double-checkmark': IoCheckmarkDone,
  'expand-outline': IoExpandOutline,
  'eye-off-outline': IoEyeOffOutline,
  'eye-outline': IoEyeOutline,
  'file-tray-outline': IoFileTrayOutline,
  'grid-outline': IoGridOutline,
  'hand-left-outline': IoHandLeftOutline,
  'home': IoHome,
  'home-outline': IoHomeOutline,
  'information-circle-outline': IoInformationCircleOutline,
  'list-outline': IoListOutline,
  'location': IoLocation,
  'location-outline': IoLocationOutline,
  'lock-closed-outline': IoLockClosedOutline,
  'log-out-outline': IoLogOutOutline,
  'mail-outline': IoMailOutline,
  'map-outline': IoMapOutline,
  'menu': IoMenu,
  'moon-outline': IoMoonOutline,
  'navigate': IoNavigate,
  'navigate-circle-outline': IoNavigateCircleOutline,
  'navigate-outline': IoNavigateOutline,
  'notifications-off-outline': IoNotificationsOffOutline,
  'notifications-outline': IoNotificationsOutline,
  'paper-plane': IoPaperPlane,
  'paper-plane-outline': IoPaperPlaneOutline,
  'people': IoPeople,
  'people-circle-outline': IoPeopleCircleOutline,
  'people-outline': IoPeopleOutline,
  'person-add': IoPersonAdd,
  'person-add-outline': IoPersonAddOutline,
  'person-circle-outline': IoPersonCircleOutline,
  'person-outline': IoPersonOutline,
  'phone-portrait-outline': IoPhonePortraitOutline,
  'pin-outline': IoPinOutline,
  'radio-outline': IoRadioOutline,
  'refresh': IoRefresh,
  'search': IoSearch,
  'search-outline': IoSearchOutline,
  'settings': IoSettings,
  'settings-outline': IoSettingsOutline,
  'sunny-outline': IoSunnyOutline,
  'swap-horizontal-outline': IoSwapHorizontalOutline,
  'time': IoTime,
  'time-outline': IoTimeOutline,
  'trash-outline': IoTrashOutline,
  'walk-outline': IoWalkOutline,
  'warning-outline': IoWarningOutline,
};

export default function Icon({
  name,
  size = 20,
  color = 'currentColor',
  className = '',
  style,
  ...rest
}) {
  const Glyph = ICONS[name] || IoEllipseOutline;

  if (!ICONS[name] && name) {
    // Mirrors RN's silent fallback, but tells the developer which name is new.
    if (typeof console !== 'undefined' && !Icon.warned?.[name]) {
      Icon.warned = { ...(Icon.warned || {}), [name]: true };
      console.warn(`Icon: unknown Ionicon name '${name}' - rendering a dot.`);
    }
  }

  return (
    <Glyph
      size={size}
      color={color}
      className={`shrink-0 ${className}`}
      style={style}
      aria-hidden="true"
      focusable="false"
      {...rest}
    />
  );
}
