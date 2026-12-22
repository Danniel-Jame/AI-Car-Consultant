"""Canonical feature keys and exact source fields; labels are never evidence."""

FEATURE_TAXONOMY = {
    "camera_360": {"name": "Camera 360°", "category": "safety", "fields": ["safety.360Camera"]},
    "rear_camera": {"name": "Camera lùi", "category": "safety", "fields": ["safety.reverseCamera"]},
    "abs": {"name": "Chống bó cứng phanh ABS", "category": "safety", "fields": ["safety.abs"]},
    "ebd": {"name": "Phân phối lực phanh EBD", "category": "safety", "fields": ["safety.ebd"]},
    "brake_assist": {"name": "Hỗ trợ phanh BA", "category": "safety", "fields": ["safety.ba"]},
    "esc": {"name": "Cân bằng điện tử ESC", "category": "safety", "fields": ["safety.esc"]},
    "traction_control": {"name": "Kiểm soát lực kéo TCS", "category": "safety", "fields": ["safety.tcs"]},
    "isofix": {"name": "Móc ghế trẻ em ISOFIX", "category": "safety", "fields": ["safety.isofix"]},
    "rear_parking_assist": {"name": "Cảm biến đỗ xe phía sau", "category": "safety", "fields": ["safety.rearParkingSensor"]},
    "hill_start_assist": {"name": "Hỗ trợ khởi hành ngang dốc", "category": "safety", "fields": ["safety.has"]},
    "rollover_mitigation": {"name": "Kiểm soát lật ROM", "category": "safety", "fields": ["safety.rom"]},
    "cruise_control": {"name": "Ga tự động cơ bản", "category": "adas", "fields": ["adas.cruiseControl"]},
    "blind_spot_warning": {"name": "Cảnh báo điểm mù", "category": "adas", "fields": ["adas.blindSpotWarning"]},
    "rear_cross_traffic_warning": {"name": "Cảnh báo phương tiện cắt ngang phía sau", "category": "adas", "fields": ["adas.rearCrossTrafficWarning"]},
    "traffic_sign_recognition": {"name": "Nhận diện biển báo", "category": "adas", "fields": ["adas.recognizingSignals"]},
    "lane_departure_warning": {"name": "Cảnh báo lệch làn", "category": "adas", "fields": ["adas.lane_departure_warning"]},
    "voice_assistant": {"name": "Trợ lý ảo VinFast", "category": "connectivity", "fields": ["voice_assistant"]},
    "regenerative_braking": {"name": "Phanh tái sinh", "category": "powertrain", "fields": ["regenerative_braking"]},
    "led_headlight": {"name": "Đèn pha LED", "category": "exterior", "fields": ["headlights"]},
    "auto_climate": {"name": "Điều hòa tự động", "category": "comfort", "fields": ["air_conditioner"]},
}
FEATURE_ALIASES = {"Camera 360": "camera_360", "360 Camera": "camera_360", "Around View Monitor": "camera_360", "Camera toàn cảnh": "camera_360", "safety.360Camera": "camera_360"}

FEATURE_CATEGORIES = {
    "ac_charging": "powertrain", "dc_fast_charging": "powertrain",
    "auto_climate": "comfort", "blind_spot_indicator": "safety", "drl": "exterior",
    "electric_adjustment": "exterior", "electric_fold": "exterior",
    "electric_seat_adjustment": "comfort", "electric_tailgate": "comfort",
    "infotainment": "infotainment", "led_headlight": "exterior", "mirror_heating": "exterior",
    "multifunction_buttons": "interior", "navigation": "infotainment", "rear_seat_fold": "interior",
    "seat_heating": "comfort", "seat_ventilation": "comfort", "steering_wheel_heating": "comfort",
    "usb_ports": "infotainment", "voice_assistant": "connectivity", "wireless_charging": "comfort",
    "rear_8_in_display": "infotainment", "adaptive_fsd_suspension": "chassis",
}


def canonical_feature(name):
    return FEATURE_ALIASES.get(name, name)


def feature_value(key, value):
    if value is True or value == "Có":
        return True, "standard"
    if value is False or value == "Không":
        return False, "standard"
    if value == "Phụ kiện chính hãng":
        return None, "optional"
    if key == "cruise_control" and value in {"Giám sát hành trình cơ bản", "Ga tự động cơ bản"}:
        return True, "standard"
    if key == "voice_assistant" and value == "Trợ lý ảo VinFast":
        return True, "standard"
    if key == "led_headlight" and value in {"LED", "Full LED tự động"}:
        return True, "standard"
    if key == "led_headlight" and value == "Halogen":
        return False, "standard"
    if key == "auto_climate" and value == "Tự động, 1 vùng":
        return True, "standard"
    if key == "auto_climate" and value == "Chỉnh cơ":
        return False, "standard"
    return None, None
