"""
SolarMind AI - Physics Engine Unit Tests
"""

import pytest
from app.physics import PhysicsInput, calculate_photovoltaics


def test_standard_photovoltaic_calculation():
    """Verify standard STC calculation (1000 W/m², 2m², 40V, 10A)."""
    inp = PhysicsInput(
        voltage=40.0,
        current=10.0,
        irradiance=1000.0,
        panel_area=2.0,
        ambient_temp=25.0,
        noct=45.0,
        temp_coefficient=-0.38
    )
    result = calculate_photovoltaics(inp)

    # Electrical Power: 40V * 10A = 400W
    assert result.electrical_power_watts == 400.0
    assert result.electrical_power_kw == 0.4

    # Solar Input: 1000 W/m² * 2 m² = 2000W
    assert result.solar_input_power_watts == 2000.0
    assert result.solar_input_power_kw == 2.0

    # Efficiency: 400 / 2000 = 20.0%
    assert result.instantaneous_efficiency_percent == 20.0
    assert result.is_physically_viable is True
    assert result.exceeds_shockley_queisser is False


def test_temperature_derating():
    """Verify cell heating increases temperature above ambient and derates power."""
    inp = PhysicsInput(
        voltage=40.0,
        current=10.0,
        irradiance=1000.0,
        panel_area=2.0,
        ambient_temp=30.0,
        noct=45.0,
        temp_coefficient=-0.38
    )
    result = calculate_photovoltaics(inp)

    # T_cell = 30 + ((45 - 20) / 800) * 1000 = 30 + (25 / 800) * 1000 = 30 + 31.25 = 61.25°C
    assert abs(result.cell_temperature_celsius - 61.2) < 0.2

    # Delta T = 61.25 - 25 = 36.25°C
    # f_T = 1 + (-0.0038) * 36.25 = 0.86225
    # The measured 400 W is already at that cell temperature, so the 25 °C equivalent is
    # 400 / 0.86225 = 463.9 W and the heat already cost this reading about 63.9 W.
    assert abs(result.temperature_factor - 0.8623) < 0.001
    assert abs(result.stc_equivalent_power_watts - 463.9) < 0.5
    assert abs(result.thermal_loss_watts - 63.9) < 0.5
    assert result.thermal_loss_watts > 0.0
    # The measured power itself is not derated a second time.
    assert result.electrical_power_watts == 400.0


def test_expected_power_and_performance_ratio():
    """A clean 400 W module at 45 °C ambient and 900 W/m² should make 294 W, not 240 W."""
    inp = PhysicsInput(
        voltage=39.2,
        current=7.5,
        irradiance=900.0,
        panel_area=1.95,
        ambient_temp=45.0,
        noct=45.0,
        temp_coefficient=-0.38,
        rated_power_watts=400.0,
    )
    result = calculate_photovoltaics(inp)

    # T_cell = 45 + (25/800) * 900 = 73.125 °C ; f_T = 1 - 0.0038 * 48.125 = 0.8171
    assert abs(result.cell_temperature_celsius - 73.1) < 0.2
    # P_expected = 400 * 0.9 * 0.8171 = 294.2 W
    assert abs(result.expected_power_watts - 294.2) < 0.5
    # 294 W of measured power is a clean module: PR ~ 1.0
    assert abs(result.performance_ratio - 1.0) < 0.01


def test_performance_ratio_without_rated_power():
    """Without a datasheet rating the physics stays available and PR is simply absent."""
    inp = PhysicsInput(
        voltage=34.5,
        current=8.0,
        irradiance=900.0,
        panel_area=1.95,
        ambient_temp=45.0,
    )
    result = calculate_photovoltaics(inp)
    assert result.expected_power_watts is None
    assert result.performance_ratio is None
    assert result.instantaneous_efficiency_percent > 0.0


def test_negative_voltage_validation():
    """Verify negative voltage is rejected."""
    with pytest.raises(ValueError):
        PhysicsInput(
            voltage=-10.0,
            current=5.0,
            irradiance=800.0,
            panel_area=1.6
        )


def test_zero_irradiance_validation():
    """Verify zero or negative irradiance is rejected."""
    with pytest.raises(ValueError):
        PhysicsInput(
            voltage=30.0,
            current=5.0,
            irradiance=0.0,
            panel_area=1.6
        )


def test_shockley_queisser_warning():
    """Verify that unrealistic efficiencies trigger SQ flag and warning note."""
    # 500W output for 1000W input = 50% efficiency (violates single junction Si limit)
    inp = PhysicsInput(
        voltage=50.0,
        current=10.0,
        irradiance=1000.0,
        panel_area=1.0  # 1000W in, 500W out -> 50%
    )
    result = calculate_photovoltaics(inp)
    assert result.instantaneous_efficiency_percent == 50.0
    assert result.exceeds_shockley_queisser is True
    assert any("Shockley-Queisser" in note for note in result.notes)
