import pytest

from src.agents.nba import detect_nba_level


def test_nba_level_4b_buying_signals():
    assert detect_nba_level([], "Tôi muốn đặt cọc xe VF 6") == "4b"
    assert detect_nba_level([], "Thủ tục ký hợp đồng thế nào?") == "4b"
    assert detect_nba_level([{"role": "user", "content": "Khi nào có ưu đãi khuyến mãi?"}], "") == "4b"


def test_nba_level_4a_curious_signals():
    assert detect_nba_level([], "Thời gian giao xe bao lâu vậy em?") == "4a"
    assert detect_nba_level([], "Thủ tục đăng ký biển số thế nào?") == "4a"


def test_nba_level_1_default():
    assert detect_nba_level([], "VF 6 có mấy màu?") == "1"
    assert detect_nba_level([], "") == "1"
