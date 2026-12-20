import pytest
from app.services.calculator import compute_unit_economics


def test_deterministic_calculator_standard():
    result = compute_unit_economics(
        fixed_cost=5000,
        variable_cost_per_unit=40,
        selling_price=80,
    )
    assert result["unit_cost"] == 40.0
    assert result["margin_amount"] == 40.0
    assert result["margin_percent"] == 50.0
    assert result["breakeven_feasible"] is True
    assert result["breakeven_units"] == 125.0
    assert result["breakeven_revenue"] == 10000.0


def test_calculator_handles_zero_division_safely():
    # selling_price == variable_cost_per_unit
    equal_res = compute_unit_economics(
        fixed_cost=3000,
        variable_cost_per_unit=50,
        selling_price=50,
    )
    assert equal_res["margin_amount"] == 0.0
    assert equal_res["breakeven_feasible"] is False
    assert equal_res["breakeven_units"] is None
    assert equal_res["breakeven_revenue"] is None

    # selling_price < variable_cost_per_unit
    loss_res = compute_unit_economics(
        fixed_cost=3000,
        variable_cost_per_unit=60,
        selling_price=45,
    )
    assert loss_res["margin_amount"] == -15.0
    assert loss_res["breakeven_feasible"] is False
    assert loss_res["breakeven_units"] is None


def test_calculator_rejects_negative_inputs():
    with pytest.raises(ValueError):
        compute_unit_economics(-100, 10, 20)
