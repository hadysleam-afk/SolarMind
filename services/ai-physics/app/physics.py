"""
SolarMind AI - Photovoltaic Physics Engine
===========================================
This module provides rigorously validated physical calculations for photovoltaic systems:
1. Electrical Output Power: P = V * I
2. Optical Solar Input Power: P_in = G * A
3. Conversion Efficiency: eta = (P_out / P_in) * 100%
4. Cell Temperature Estimation (King/NOCT model):
   T_cell = T_amb + ((NOCT - 20) / 800) * G
5. Temperature-Derated Power & Efficiency:
   P_temp = P_stc * [1 + gamma * (T_cell - 25)]
6. Physical limit checks based on the Shockley-Queisser limit (~33.7% for single junction silicon).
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
    temp_adjusted_power_watts: float = Field(..., description="Temperature-adjusted power accounting for thermal derating in W")
    temp_adjusted_efficiency_percent: float = Field(..., description="Temperature-adjusted efficiency in %")
    thermal_loss_watts: float = Field(..., description="Power loss attributable to temperature deviation from 25°C in W")
    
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

    # 5. Temperature-derated power:
    # Delta T relative to Standard Test Conditions (STC: 25°C)
    delta_t = t_cell - 25.0
    # gamma is in %/°C, so divide by 100
    temp_derate_factor = 1.0 + (gamma / 100.0) * delta_t
    
    # Ensure factor is non-negative
    temp_derate_factor = max(0.0, temp_derate_factor)
    p_temp = p_out * temp_derate_factor
    eta_temp = (p_temp / p_in) * 100.0
    thermal_loss = p_out - p_temp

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
            f"Cell temperature estimated at {t_cell:.1f}°C (+{delta_t:.1f}°C above STC), causing {thermal_loss:.1f}W ({abs(gamma * delta_t):.2f}%) thermal power derating."
        )
    elif delta_t < 0:
        notes.append(
            f"Cell temperature ({t_cell:.1f}°C) is cooler than STC (25°C), yielding an estimated thermal performance gain of {abs(thermal_loss):.1f}W."
        )

    return PhysicsResult(
        electrical_power_watts=round(p_out, 2),
        electrical_power_kw=round(p_out_kw, 4),
        solar_input_power_watts=round(p_in, 2),
        solar_input_power_kw=round(p_in_kw, 4),
        instantaneous_efficiency_percent=round(eta, 2),
        cell_temperature_celsius=round(t_cell, 1),
        temp_adjusted_power_watts=round(p_temp, 2),
        temp_adjusted_efficiency_percent=round(eta_temp, 2),
        thermal_loss_watts=round(thermal_loss, 2),
        is_physically_viable=is_viable,
        exceeds_shockley_queisser=exceeds_sq,
        notes=notes
    )
