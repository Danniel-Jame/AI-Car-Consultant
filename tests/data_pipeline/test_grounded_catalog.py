from pathlib import Path

import pytest
from sqlalchemy.orm import sessionmaker

import src.services.grounded_answers as grounded_answers
from scripts.data_pipeline.build_serving_catalog import build
from src.models.catalog_schemas import CatalogDocument
from src.services.catalog_loader import load_catalog_document, read_catalog_document
from src.services.foundation_loader import load_foundation
from src.services.grounded_answers import answer


@pytest.fixture(autouse=True)
def grounded_database(db_session, monkeypatch):
    load_catalog_document(db_session, read_catalog_document(Path("data/catalog/catalog_normalized.json")))
    load_foundation(db_session)
    factory = sessionmaker(bind=db_session.bind, autoflush=False, expire_on_commit=False)
    monkeypatch.setattr(grounded_answers, "get_session_factory", lambda: factory)


def test_normalized_catalog_is_loadable_and_complete():
    document = CatalogDocument.model_validate(build())
    assert len(document.vehicles) == 7
    assert sum(len(vehicle.variants) for vehicle in document.vehicles) == 13
    facts = [fact for vehicle in document.vehicles for variant in vehicle.variants for fact in variant.facts]
    assert sum(fact.verification_status == "verified" for fact in facts) >= 108
    assert any(fact.verification_status == "unverified" for fact in facts)


def test_factual_answer_uses_catalog_and_labels_uncertainty():
    response = answer("Pin VF 6 Eco bao nhiêu kWh?")
    assert "59.6 kWh" in response
    assert "đã xác minh" in response
    assert "vinfastauto.com" in response
    assert "hp (xấp xỉ)" in answer("VF 6 Eco có bao nhiêu mã lực?")
    assert "chưa có trường dữ liệu" in answer("VF 6 Eco có tự lái cấp 4 không?")
    assert "đã xác minh" in answer("VF 6 Eco công suất bao nhiêu kW?")
    assert "130 kW" in answer("VF 6 Eco công suất bao nhiêu kW?")


def test_comparison_requires_two_variants_and_shows_standards():
    assert "VF6 ECO" in answer("So sánh VF 3 Eco và VF 6 Eco về quãng đường", compare=True)
    assert "NEDC" in answer("So sánh VF 3 Eco và VF 6 Eco về quãng đường", compare=True)
    assert "chuẩn đo khác nhau" not in answer("So sánh VF 3 Eco và VF 6 Eco về quãng đường", compare=True)
    assert "đúng hai phiên bản" in answer("So sánh VF 6 và VF 8", compare=True)


def test_warranty_answer_has_primary_source():
    response = answer("Pin VF 8 được bảo hành bao lâu?")
    assert "200.000 km" in response
    assert "chinh-sach-bao-hanh-oto" in response
