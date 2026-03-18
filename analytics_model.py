"""
Analytics modeling utilities for cleaned OPMM data using pandas.

This module helps transform cleaned, tabular OPMM data into an
analytics-ready, star-schema-like model with:
- a quarterly fact table
- minimal dimension tables for organizations, metrics, and time periods

The primary entry point is ``build_star_schema``.
"""

from __future__ import annotations

from typing import Dict, Iterable, List, Mapping, Optional, Sequence
import re

import pandas as pd
from pandas import DataFrame


QuarterColumns = List[str]


def detect_quarter_columns(
    df: DataFrame,
    *,
    pattern: str = r"^Q[1-4]$",
    include_suffix_quarters: bool = False,
) -> QuarterColumns:
    """
    Detect quarter-valued columns in a DataFrame.

    By default this looks for columns named exactly ``Q1``, ``Q2``, ``Q3``,
    or ``Q4``. When ``include_suffix_quarters`` is True, it also considers
    columns whose *suffix* matches the pattern (e.g. ``revenue_Q1``).
    """
    quarter_cols: List[str] = []
    base_regex = re.compile(pattern)

    for col in df.columns:
        col_str = str(col)
        if base_regex.match(col_str):
            quarter_cols.append(col_str)
        elif include_suffix_quarters:
            parts = col_str.split("_")
            if parts and base_regex.match(parts[-1]):
                quarter_cols.append(col_str)

    # Ensure deterministic ordering like Q1..Q4 when possible
    def _quarter_sort_key(name: str) -> tuple[int, str]:
        m = re.search(r"Q([1-4])", name)
        if m:
            return (int(m.group(1)), name)
        return (99, name)

    quarter_cols_sorted = sorted(set(quarter_cols), key=_quarter_sort_key)
    return quarter_cols_sorted


def unpivot_quarters(
    df: DataFrame,
    quarter_cols: Sequence[str],
    *,
    id_cols: Sequence[str],
    value_name: str = "value",
    quarter_name: str = "quarter",
) -> DataFrame:
    """
    Unpivot a wide table with quarter columns into long format.

    Parameters
    ----------
    df:
        Input DataFrame containing quarter value columns.
    quarter_cols:
        Columns that hold quarter values (e.g. Q1, Q2, Q3, Q4).
    id_cols:
        Columns to keep as identifiers (e.g. org_id, metric_id, year).
    value_name:
        Name of the value column in the output.
    quarter_name:
        Name of the quarter indicator column in the output.
    """
    if not quarter_cols:
        raise ValueError("unpivot_quarters requires at least one quarter column.")

    for col in quarter_cols:
        if col not in df.columns:
            raise KeyError(f"Quarter column {col!r} not found in DataFrame.")

    for col in id_cols:
        if col not in df.columns:
            raise KeyError(f"Identifier column {col!r} not found in DataFrame.")

    long_df = df.melt(
        id_vars=list(id_cols),
        value_vars=list(quarter_cols),
        var_name=quarter_name,
        value_name=value_name,
    )

    # Normalize quarter values to a simple, consistent representation
    def _normalize_quarter_label(val: object) -> object:
        if pd.isna(val):
            return val
        text = str(val).strip().upper()
        # Convert "Q1", "Q2", etc. to just the integer 1-4
        m = re.match(r"Q([1-4])$", text)
        if m:
            return int(m.group(1))
        return text

    long_df[quarter_name] = long_df[quarter_name].map(_normalize_quarter_label)
    return long_df


def build_period_key(
    df: DataFrame,
    *,
    year_col: str,
    quarter_col: str,
    key_name: str = "period_key",
    key_format: str = "string",
) -> DataFrame:
    """
    Add a period key column to the DataFrame.

    Parameters
    ----------
    year_col:
        Column containing calendar or fiscal year (integer-like).
    quarter_col:
        Column containing quarter number (1-4) or label (e.g. \"Q1\").
    key_name:
        Name of the period key column to create.
    key_format:
        \"string\" for values like \"2024Q1\", \"int\" for e.g. 20241.
    """
    if year_col not in df.columns:
        raise KeyError(f"Year column {year_col!r} not found in DataFrame.")
    if quarter_col not in df.columns:
        raise KeyError(f"Quarter column {quarter_col!r} not found in DataFrame.")

    def _to_quarter_int(val: object) -> int:
        if pd.isna(val):
            return pd.NA  # type: ignore[return-value]
        if isinstance(val, (int, float)) and not isinstance(val, bool):
            return int(val)
        text = str(val).strip().upper()
        m = re.match(r"Q?([1-4])$", text)
        if not m:
            raise ValueError(f"Cannot interpret quarter value: {val!r}")
        return int(m.group(1))

    year_series = df[year_col]
    quarter_series = df[quarter_col].map(_to_quarter_int)

    if key_format == "string":
        df[key_name] = year_series.astype("Int64").astype(str) + "Q" + quarter_series.astype("Int64").astype(str)  # type: ignore[assignment]
    elif key_format == "int":
        df[key_name] = year_series.astype("Int64") * 10 + quarter_series.astype("Int64")  # type: ignore[assignment]
    else:
        raise ValueError(f"Unsupported key_format: {key_format!r}")

    return df


def build_fact_table(
    unpivoted_df: DataFrame,
    *,
    org_id_col: str,
    metric_id_col: str,
    year_col: str,
    quarter_col: str,
    value_col: str = "value",
    period_key_col: str = "period_key",
    period_key_format: str = "string",
) -> DataFrame:
    """
    Build the core fact table at (org, metric, period) grain.

    The fact table uses natural keys by default:
    - org_id_col
    - metric_id_col
    - period_key_col (derived from year and quarter)
    """
    required_cols = {org_id_col, metric_id_col, year_col, quarter_col, value_col}
    missing = required_cols.difference(unpivoted_df.columns)
    if missing:
        raise KeyError(f"unpivoted_df is missing required columns: {sorted(missing)!r}")

    df = unpivoted_df.copy()
    df = build_period_key(
        df,
        year_col=year_col,
        quarter_col=quarter_col,
        key_name=period_key_col,
        key_format=period_key_format,
    )

    fact_cols = [org_id_col, metric_id_col, period_key_col, year_col, quarter_col, value_col]
    fact_df = df[fact_cols].copy()

    # Drop rows with no value at all; keep zeroes and legitimate falsy values.
    fact_df = fact_df[fact_df[value_col].notna()]

    # Remove exact duplicates at the grain level
    fact_df = fact_df.drop_duplicates(subset=[org_id_col, metric_id_col, period_key_col])
    fact_df = fact_df.reset_index(drop=True)
    return fact_df


def build_dimension_tables(
    org_df: DataFrame,
    metric_df: DataFrame,
    period_df_source: DataFrame,
    *,
    org_id_col: str = "org_id",
    org_name_col: str = "org_name",
    metric_id_col: str = "metric_id",
    metric_name_col: str = "metric_name",
    metric_group_col: Optional[str] = None,
    year_col: str = "year",
    quarter_col: str = "quarter",
    period_key_col: str = "period_key",
) -> Dict[str, DataFrame]:
    """
    Build minimal dimension tables from source DataFrames.

    All dimensions use natural keys for simplicity. The fact table should use
    the same natural key columns as foreign keys.
    """
    if org_id_col not in org_df.columns:
        raise KeyError(f"Organization ID column {org_id_col!r} not found in org_df.")
    if org_name_col not in org_df.columns:
        raise KeyError(f"Organization name column {org_name_col!r} not found in org_df.")

    if metric_id_col not in metric_df.columns:
        raise KeyError(f"Metric ID column {metric_id_col!r} not found in metric_df.")
    if metric_name_col not in metric_df.columns:
        raise KeyError(f"Metric name column {metric_name_col!r} not found in metric_df.")

    for col in (year_col, quarter_col, period_key_col):
        if col not in period_df_source.columns:
            raise KeyError(f"Period column {col!r} not found in period_df_source.")

    dim_org_cols = [org_id_col, org_name_col]
    dim_org = org_df[dim_org_cols].drop_duplicates(subset=[org_id_col]).reset_index(drop=True)

    dim_metric_cols: List[str] = [metric_id_col, metric_name_col]
    if metric_group_col and metric_group_col in metric_df.columns:
        dim_metric_cols.append(metric_group_col)
    dim_metric = metric_df[dim_metric_cols].drop_duplicates(subset=[metric_id_col]).reset_index(drop=True)

    dim_period_cols = [period_key_col, year_col, quarter_col]
    dim_period = (
        period_df_source[dim_period_cols]
        .drop_duplicates(subset=[period_key_col])
        .sort_values(by=[year_col, quarter_col])
        .reset_index(drop=True)
    )

    return {
        "dim_org": dim_org,
        "dim_metric": dim_metric,
        "dim_period": dim_period,
    }


def build_star_schema(
    org_df: DataFrame,
    metric_df: DataFrame,
    value_df: DataFrame,
    *,
    org_id_col: str = "org_id",
    org_name_col: str = "org_name",
    metric_id_col: str = "metric_id",
    metric_name_col: str = "metric_name",
    metric_group_col: Optional[str] = None,
    year_col: str = "year",
    quarter_col: str = "quarter",
    value_col: str = "value",
    quarter_cols: Optional[Sequence[str]] = None,
    id_cols: Optional[Sequence[str]] = None,
    period_key_col: str = "period_key",
    period_key_format: str = "string",
) -> Dict[str, DataFrame]:
    """
    Build a star-schema-like set of tables from OPMM inputs.

    Parameters
    ----------
    org_df:
        DataFrame with at least organization identifiers and names.
    metric_df:
        DataFrame with metric identifiers and names (and optional group).
    value_df:
        Observational data. This can either be:
        - wide: quarter values in separate columns (e.g. Q1..Q4), or
        - long: one row per (org, metric, year, quarter) with a single value column.
    quarter_cols:
        If provided, treat value_df as wide and unpivot using these columns.
        If None, they are auto-detected; if none are found, value_df is
        assumed to already be in long format.
    id_cols:
        Identifier columns to keep when unpivoting a wide table. If None,
        defaults to [org_id_col, metric_id_col, year_col].

    Returns
    -------
    A dict of DataFrames:
        - \"fact_opmm\": the quarterly fact table
        - \"dim_org\": organization dimension
        - \"dim_metric\": metric dimension
        - \"dim_period\": time/period dimension
    """
    if id_cols is None:
        id_cols = [org_id_col, metric_id_col, year_col]

    if quarter_cols is None:
        detected = detect_quarter_columns(value_df)
        quarter_cols = detected if detected else []

    if quarter_cols:
        long_df = unpivot_quarters(
            value_df,
            quarter_cols=list(quarter_cols),
            id_cols=list(id_cols),
            value_name=value_col,
            quarter_name=quarter_col,
        )
    else:
        # Assume already-long format with a quarter column and value column
        required_cols = set(id_cols) | {quarter_col, value_col}
        missing = required_cols.difference(value_df.columns)
        if missing:
            raise KeyError(
                "value_df is treated as long format but is missing "
                f"required columns: {sorted(missing)!r}"
            )
        long_df = value_df.copy()

    fact_df = build_fact_table(
        long_df,
        org_id_col=org_id_col,
        metric_id_col=metric_id_col,
        year_col=year_col,
        quarter_col=quarter_col,
        value_col=value_col,
        period_key_col=period_key_col,
        period_key_format=period_key_format,
    )

    dims = build_dimension_tables(
        org_df,
        metric_df,
        period_df_source=fact_df,
        org_id_col=org_id_col,
        org_name_col=org_name_col,
        metric_id_col=metric_id_col,
        metric_name_col=metric_name_col,
        metric_group_col=metric_group_col,
        year_col=year_col,
        quarter_col=quarter_col,
        period_key_col=period_key_col,
    )

    # Star schema relationships (example):
    #   fact_opmm.org_id     -> dim_org.org_id       (organization dimension)
    #   fact_opmm.metric_id  -> dim_metric.metric_id (metric dimension)
    #   fact_opmm.period_key -> dim_period.period_key (time/quarter dimension)
    # Each fact row represents a single metric value for a given org and quarter.

    return {
        "fact_opmm": fact_df,
        "dim_org": dims["dim_org"],
        "dim_metric": dims["dim_metric"],
        "dim_period": dims["dim_period"],
    }


def _example_usage() -> Mapping[str, DataFrame]:
    """
    Small in-memory example demonstrating the star schema output.

    This is intended for interactive exploration or doctest-like usage,
    not as a production API surface.
    """
    org_df = pd.DataFrame(
        {
            "org_id": [1, 2],
            "org_name": ["Org A", "Org B"],
        }
    )

    metric_df = pd.DataFrame(
        {
            "metric_id": [101],
            "metric_name": ["Revenue"],
        }
    )

    value_df = pd.DataFrame(
        {
            "org_id": [1, 2],
            "metric_id": [101, 101],
            "year": [2024, 2024],
            "Q1": [100.0, 200.0],
            "Q2": [110.0, 210.0],
            "Q3": [120.0, 220.0],
            "Q4": [130.0, 230.0],
        }
    )

    return build_star_schema(
        org_df=org_df,
        metric_df=metric_df,
        value_df=value_df,
    )

