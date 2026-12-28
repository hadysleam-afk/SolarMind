"""
SolarMind AI - Photovoltaic Physics Engine
===========================================
This module provides rigorously validated physical calculations for photovoltaic systems:
1. Electrical Output Power: P = V * I
2. Optical Solar Input Power: P_in = G * A
3. Conversion Efficiency: eta = (P_out / P_in) * 100%
4. Cell Temperature Estimation (King/NOCT model):
   T_cell = T_amb + ((NOCT - 20) / 800) * G
5. Temperature normalisation of a measured operating point:
   f_T = 1 + gamma * (T_cell - 25)
   P_STC_equivalent = P_out / f_T   (what this module would make at 25 °C cells)
   Thermal loss = P_STC_equivalent - P_out
6. Expected power at the measured conditions and the performance ratio:
   P_expected = P_rated * (G / 1000) * f_T ;  PR = P_out / P_expected
7. Physical limit checks based on the Shockley-Queisser limit (~33.7% for single junction silicon).

Why step 5 divides instead of multiplying: V * I is the power the module is producing
AT ITS CURRENT CELL TEMPERATURE, so the temperature effect is already inside it. Applying
f_T to it again would count the same loss twice. Dividing brings the measured point back
to a 25 °C reference, and the difference is the thermal loss the measurement already
carries.
"""

from typing import Dict, Any, List, Optional
from pydantic import BaseModel, Field, field_validator


class PhysicsInput(BaseModel):
    voltage: float = Field(..., description="Measured or operating voltage in Volts (V)")
    current: float = Field(..., description="Measured or operating current in Amperes (A)")
    irradiance: float = Field(..., description="Solar plane-of-array irradiance in W/m²")
    panel_area: float = Field(..., description="Active photovoltaic surface area in m²")
    ambient_temp: Optional[float] = Field(25.0, description="Ambient air temperature in °C (Default: 25.0°C STC)")
    noct: Optional[float] = Field(45.0, description="Nominal Operating Cell Temperature in °C (Default: 45.0°C)")
    temp_coefficient: Optional[float] = Field(-0.38, description="Temperature coefficient of Pmax (%/°C, typically -0.35 to -0.45)")
    rated_power_watts: Optional[float] = Field(
        None,
        description="Module rated power Pmax at STC in W, from the datasheet. Required for expected power and performance ratio.",
    )

    @field_validator("rated_power_watts")
    @classmethod
    def validate_rated_power(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and (v <= 0 or v > 1500):
            raise ValueError("Rated module power must be between 0 and 1500 W.")
        return v

    @field_validator("voltage")
    @classmethod
    def validate_voltage(cls, v: float) -> float:
        if v < 0:
            raise ValueError("Voltage cannot be negative for power generation.")
        if v > 1500:
            raise ValueError("Voltage exceeds maximum standard utility PV string threshold (1500V).")
        return v

    @field_validator("current")
    @classmethod
    def validate_current(cls, v: float) -> float:
        if v < 0:
            raise ValueError("Current cannot be negative for normal forward generation mode.")
        if v > 50:
            raise ValueError("Current exceeds realistic single panel/string current limits (50A).")
        return v

    @field_validator("irradiance")
    @classmethod
    def validate_irradiance(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("Irradiance must be strictly positive (greater than 0 W/m²).")
        if v > 1400:
            raise ValueError("Irradiance exceeds maximum terrestrial solar constant (~1361 W/m² plus concentrator margin).")
        return v

    @field_validator("panel_area")
    @classmethod
    def validate_panel_area(cls, v: float) -> float:
        if v <= 0:
            raise ValueError("Panel area must be strictly positive (greater than 0 m²).")
        if v > 20:
            raise ValueError("Individual panel area exceeds standard physical dimensions (max 20 m²).")
        return v

    @field_validator("noct")
    @classmethod
    def validate_noct(cls, v: Optional[float]) -> Optional[float]:
        if v is not None and (v < 20 or v > 70):
            raise ValueError("NOCT must be within realistic physical operating range (20°C to 70°C).")
        return v


class PhysicsResult(BaseModel):
    # Electrical
    electrical_power_watts: float = Field(..., description="Electrical power output P = V * I in Watts (W)")
    electrical_power_kw: float = Field(..., description="Electrical power in kilowatts (kW)")
    
    # Optical input
    solar_input_power_watts: float = Field(..., description="Input solar radiant power P_in = G * A in Watts (W)")
    solar_input_power_kw: float = Field(..., description="Input solar radiant power in kilowatts (kW)")
    
    # Efficiency
    instantaneous_efficiency_percent: float = Field(..., description="Conversion efficiency eta = (P_out / P_in) * 100")
    
    # Thermal corrections
    cell_temperature_celsius: float = Field(..., description="Estimated PV cell temperature using NOCT model in °C")
    temperature_factor: float = Field(..., description="f_T = 1 + gamma * (T_cell - 25): the fraction of STC power this cell temperature allows")
    stc_equivalent_power_watts: float = Field(..., description="Measured power normalised back to 25 °C cells: P_out / f_T, in W")
    stc_equivalent_efficiency_percent: float = Field(..., description="Efficiency at 25 °C cells: stc_equivalent_power / P_in, in %")
    thermal_loss_watts: float = Field(..., description="Power this measurement already lost to cell temperature: stc_equivalent_power - P_out, in W")

    # Performance against the datasheet module
    expected_power_watts: Optional[float] = Field(None, description="What the rated module should make at this irradiance and cell temperature, in W. Null when no rated power was supplied.")
    performance_ratio: Optional[float] = Field(None, description="P_out / expected_power. Below 1 means the module is underperforming its own datasheet at these conditions.")
    
    # Physical Sanity & Verification Flags
    is_physically_viable: bool = Field(..., description="True if efficiency does not violate thermodynamics")
    exceeds_shockley_queisser: bool = Field(..., description="Flag if efficiency exceeds theoretical single-junction limit (~33.7%)")
    notes: List[str] = Field(default_factory=list, description="Scientific observations and physics commentary")


def calculate_photovoltaics(data: PhysicsInput) -> PhysicsResult:
    """
    Executes first-principles photovoltaic calculations with physical boundary checks.
    """
    notes: List[str] = []

    # 1. Output electrical power: P_out = V * I
    p_out = data.voltage * data.current
    p_out_kw = p_out / 1000.0

    # 2. Input solar radiation power: P_in = G * A
    p_in = data.irradiance * data.panel_area
    p_in_kw = p_in / 1000.0

    # 3. Conversion efficiency: eta = (P_out / P_in) * 100%
    if p_in <= 0.0:
        raise ZeroDivisionError("Input solar power cannot be zero or negative.")
    
    eta = (p_out / p_in) * 100.0

    # 4. Cell temperature model (NOCT method):
    # T_cell = T_amb + ((NOCT - 20) / 800) * G
    t_amb = data.ambient_temp if data.ambient_temp is not None else 25.0
    noct = data.noct if data.noct is not None else 45.0
    gamma = data.temp_coefficient if data.temp_coefficient is not None else -0.38  # %/°C

    t_cell = t_amb + ((noct - 20.0) / 800.0) * data.irradiance

    # 5. Temperature normalisation of the measured operating point.
    # Delta T relative to Standard Test Conditions (STC: 25°C)
    delta_t = t_cell - 25.0
    # gamma is in %/°C, so divide by 100
    f_t = 1.0 + (gamma / 100.0) * delta_t
    # A negative factor would be unphysical; keep a small positive floor.
    f_t = max(0.05, f_t)

    # P_out is already at T_cell, so the STC-referenced power is P_out / f_t.
    p_stc_equivalent = p_out / f_t
    eta_stc_equivalent = (p_stc_equivalent / p_in) * 100.0
    thermal_loss = p_stc_equivalent - p_out

    # 6. Expected power at the measured conditions, and the performance ratio.
    p_expected: Optional[float] = None
    performance_ratio: Optional[float] = None
    if data.rated_power_watts is not None:
        p_expected = data.rated_power_watts * (data.irradiance / 1000.0) * f_t
        if p_expected > 0:
            performance_ratio = p_out / p_expected

    # 6. Physical verification: Shockley-Queisser limit check (~33.7% for single junction Si)
    shockley_queisser_limit = 33.7
    exceeds_sq = eta > shockley_queisser_limit
    is_viable = eta <= 100.0 and eta >= 0.0

    if exceeds_sq:
        notes.append(
            f"Calculated efficiency ({eta:.2f}%) exceeds the theoretical Shockley-Queisser limit (~33.7%) "
            f"for single-junction silicon. Verify voltage, current, and irradiance sensor calibration."
        )
    if eta > 100.0:
        notes.append(
            f"Calculated efficiency ({eta:.2f}%) exceeds 100%, which violates the First Law of Thermodynamics. "
            f"Measurements are unphysical."
        )
        is_viable = False
    elif eta < 2.0 and data.irradiance > 400:
        notes.append(
            f"Efficiency ({eta:.2f}%) is abnormally low under significant irradiance ({data.irradiance} W/m²). "
            f"Check for heavy shading, disconnect, or physical degradation."
        )

    if delta_t > 0:
        notes.append(
            f"Cell temperature estimated at {t_cell:.1f}°C (+{delta_t:.1f}°C above STC). "
            f"The measurement already lost about {thermal_loss:.1f}W to that heat "
            f"(equivalent to {p_stc_equivalent:.1f}W at 25°C cells)."
        )
    elif delta_t < 0:
        notes.append(
            f"Cell temperature ({t_cell:.1f}°C) is below STC (25°C), so the module gains about "
            f"{abs(thermal_loss):.1f}W against its 25°C reference."
        )

    if performance_ratio is not None:
        if performance_ratio > 1.02:
            notes.append(
                f"Performance ratio {performance_ratio:.3f} is above 1: the module is producing more than its "
                f"datasheet rating at these conditions. Check the rated power, the irradiance sensor and the "
                f"electrical boundary (module, string or inverter) before using this reading."
            )
        else:
            notes.append(
                f"Performance ratio {performance_ratio:.3f}: the module is producing "
                f"{(1 - performance_ratio) * 100:.1f}% less than its own datasheet predicts at "
                f"{data.irradiance:.0f} W/m² and {t_cell:.1f}°C. Soiling, shading, mismatch and degradation all "
                f"sit inside that gap; separating them needs a clean reference module."
            )

    return PhysicsResult(
        electrical_power_watts=round(p_out, 2),
        electrical_power_kw=round(p_out_kw, 4),
        solar_input_power_watts=round(p_in, 2),
        solar_input_power_kw=round(p_in_kw, 4),
        instantaneous_efficiency_percent=round(eta, 2),
        cell_temperature_celsius=round(t_cell, 1),
        temperature_factor=round(f_t, 4),
        stc_equivalent_power_watts=round(p_stc_equivalent, 2),
        stc_equivalent_efficiency_percent=round(eta_stc_equivalent, 2),
        thermal_loss_watts=round(thermal_loss, 2),
        expected_power_watts=None if p_expected is None else round(p_expected, 2),
        performance_ratio=None if performance_ratio is None else round(performance_ratio, 3),
        is_physically_viable=is_viable,
        exceeds_shockley_queisser=exceeds_sq,
        notes=notes
    )
