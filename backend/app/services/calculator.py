import math
from typing import Iterable


def compute_unit_economics(
    fixed_cost: float,
    variable_cost_per_unit: float,
    selling_price: float,
) -> dict:
    """
    Deterministic unit economics and break-even calculator.
    Never performs AI guesswork; handles selling_price <= variable_cost_per_unit safely.
    """
    if fixed_cost < 0 or variable_cost_per_unit < 0 or selling_price < 0:
        raise ValueError("Costs and selling price must be non-negative (>= 0).")

    unit_cost = round(variable_cost_per_unit, 2)
    margin_amount = round(selling_price - variable_cost_per_unit, 2)

    if selling_price > 0:
        margin_percent = round((margin_amount / selling_price) * 100.0, 2)
    else:
        margin_percent = 0.0

    if margin_amount <= 0:
        return {
            "fixed_cost": round(fixed_cost, 2),
            "variable_cost_per_unit": round(variable_cost_per_unit, 2),
            "selling_price": round(selling_price, 2),
            "unit_cost": unit_cost,
            "margin_amount": margin_amount,
            "margin_percent": margin_percent,
            "breakeven_units": None,
            "breakeven_revenue": None,
            "breakeven_feasible": False,
            "note_en": (
                "Break-even is not reachable because selling price is less than or equal to variable cost per unit. "
                "Increase price or reduce per-unit cost."
            ),
            "note_hi": (
                "ब्रेक-ईवन संभव नहीं है क्योंकि बिक्री मूल्य प्रति यूनिट लागत से कम या बराबर है। "
                "कृपया बिक्री मूल्य बढ़ाएं या प्रति यूनिट लागत कम करें।"
            ),
        }

    if fixed_cost == 0:
        breakeven_units = 0.0
        breakeven_revenue = 0.0
    else:
        breakeven_units = float(math.ceil(fixed_cost / margin_amount))
        breakeven_revenue = round(breakeven_units * selling_price, 2)

    return {
        "fixed_cost": round(fixed_cost, 2),
        "variable_cost_per_unit": round(variable_cost_per_unit, 2),
        "selling_price": round(selling_price, 2),
        "unit_cost": unit_cost,
        "margin_amount": margin_amount,
        "margin_percent": margin_percent,
        "breakeven_units": breakeven_units,
        "breakeven_revenue": breakeven_revenue,
        "breakeven_feasible": True,
        "note_en": (
            f"You earn ₹{margin_amount:.2f} ({margin_percent:.1f}%) contribution per unit. "
            f"Selling {int(breakeven_units)} units (₹{breakeven_revenue:.2f} revenue) covers your ₹{fixed_cost:.2f} fixed cost."
        ),
        "note_hi": (
            f"हर यूनिट पर ₹{margin_amount:.2f} ({margin_percent:.1f}%) मार्जिन बचता है। "
            f"₹{fixed_cost:.2f} निश्चित खर्च निकालने के लिए {int(breakeven_units)} यूनिट (₹{breakeven_revenue:.2f} बिक्री) बेचनी होंगी।"
        ),
    }


def compute_ledger_totals(entries: Iterable) -> dict:
    total_income = 0.0
    total_expense = 0.0
    for entry in entries:
        amt = float(entry.amount_inr)
        if entry.entry_type == "income":
            total_income += amt
        elif entry.entry_type == "expense":
            total_expense += amt
    total_income = round(total_income, 2)
    total_expense = round(total_expense, 2)
    net_balance = round(total_income - total_expense, 2)
    return {
        "total_income": total_income,
        "total_expense": total_expense,
        "net_balance": net_balance,
    }


def compute_validation_confidence(items: Iterable) -> dict:
    items_list = list(items)
    total = len(items_list)
    completed = sum(1 for item in items_list if item.is_completed)
    percent = round((completed / total) * 100) if total > 0 else 0
    if percent >= 80:
        band = "strong"
    elif percent >= 40:
        band = "growing"
    else:
        band = "early"
    return {
        "total_checks": total,
        "completed_checks": completed,
        "confidence_percent": percent,
        "band": band,
    }
