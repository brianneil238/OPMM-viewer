"""
Data cleaning utilities for CSV/tabular data using pandas.

This module provides small, composable functions for:
- standardizing headers
- trimming whitespace
- removing fully empty rows
- removing low-information / unnecessary columns
- handling inconsistent values
- normalizing text casing
- preparing data for downstream transformation
"""

from __future__ import annotations

from typing import Any, Dict, Iterable, List, Mapping, Optional, Sequence, Union
import re

import pandas as pd
from pandas import DataFrame


def _ensure_dataframe_copy(df: DataFrame) -> DataFrame:
    """Return a shallow copy of the provided DataFrame."""
    return df.copy()


def standardize_headers(
    df: DataFrame,
    *,
    case: str = "snake",
    strip_whitespace: bool = True,
    replace_spaces_with: str = "_",
    extra_replacements: Optional[Mapping[str, str]] = None,
) -> DataFrame:
    """
    Standardize column headers into a consistent format.

    Parameters
    ----------
    df:
        Input DataFrame.
    case:
        Casing for the output headers: "snake", "lower", "upper", or "keep".
    strip_whitespace:
        If True, strip leading/trailing whitespace from headers.
    replace_spaces_with:
        Character(s) to replace whitespace and separators with (for "snake" / "lower" / "upper").
    extra_replacements:
        Optional mapping of original header -> new header to apply after normalization.
    """
    df = _ensure_dataframe_copy(df)

    def _normalize_col(col: Any) -> str:
        name = str(col)

        # Remove surrounding quotes first
        name = name.strip('"\''"")

        if strip_whitespace:
            # Trim and collapse internal whitespace
            name = " ".join(name.split())

        # Replace common separators with the configured replacement
        if replace_spaces_with:
            name = re.sub(r"[\\s\\-/]+", replace_spaces_with, name)

        # Apply casing rule
        if case == "snake":
            # Lowercase and replace non-alphanumeric with underscore
            name_lower = name.lower()
            name_lower = re.sub(r"[^0-9a-zA-Z]+", replace_spaces_with, name_lower)
            name_lower = re.sub(rf"{re.escape(replace_spaces_with)}+", replace_spaces_with, name_lower)
            name_lower = name_lower.strip(replace_spaces_with)
            name = name_lower
        elif case == "lower":
            name = name.lower()
        elif case == "upper":
            name = name.upper()
        elif case == "keep":
            # Leave as-is apart from stripping/replacement already applied
            pass
        else:
            raise ValueError(f"Unsupported case option: {case!r}")

        return name

    new_columns: List[str] = [_normalize_col(c) for c in df.columns]

    if extra_replacements:
        new_columns = [extra_replacements.get(col, col) for col in new_columns]

    df.columns = new_columns
    return df


def trim_string_values(
    df: DataFrame,
    *,
    columns: Optional[Sequence[str]] = None,
    collapse_internal: bool = False,
) -> DataFrame:
    """
    Trim leading/trailing whitespace from string-like values.

    Parameters
    ----------
    df:
        Input DataFrame.
    columns:
        Optional sequence of column names to limit trimming. If None, all object/string
        dtype columns are considered.
    collapse_internal:
        If True, collapse runs of internal whitespace to a single space.
    """
    df = _ensure_dataframe_copy(df)

    if columns is None:
        columns = list(df.select_dtypes(include=["object", "string"]).columns)

    def _trim_value(val: Any) -> Any:
        if isinstance(val, str):
            s = val.strip()
            if collapse_internal:
                s = re.sub(r"\\s+", " ", s)
            return s
        return val

    for col in columns:
        if col in df.columns:
            df[col] = df[col].map(_trim_value)

    return df


def normalize_empty_like_to_nan(
    df: DataFrame,
    *,
    empty_like_values: Optional[Iterable[Any]] = None,
) -> DataFrame:
    """
    Normalize common "empty" sentinel values to pandas NA.

    This is useful before dropping empty rows/columns.
    """
    df = _ensure_dataframe_copy(df)

    if empty_like_values is None:
        empty_like_values = [
            "",
            " ",
            "NA",
            "N/A",
            "na",
            "n/a",
            "None",
            "none",
            "null",
            "Null",
            "-",
        ]

    # Only apply replacements to object/string columns
    string_cols = list(df.select_dtypes(include=["object", "string"]).columns)
    if string_cols:
        df[string_cols] = df[string_cols].replace(list(empty_like_values), pd.NA)

    return df


def drop_fully_empty_rows(
    df: DataFrame,
    *,
    subset: Optional[Sequence[str]] = None,
) -> DataFrame:
    """
    Drop rows where all (or subset of) values are missing.
    """
    df = _ensure_dataframe_copy(df)

    if subset is None:
        return df.dropna(how="all")
    return df.dropna(how="all", subset=subset)


def drop_unnecessary_columns(
    df: DataFrame,
    *,
    drop_if_all_null: bool = True,
    drop_if_single_value: bool = True,
    known_unneeded: Optional[Sequence[str]] = None,
) -> DataFrame:
    """
    Drop low-information or explicitly unwanted columns.

    Parameters
    ----------
    df:
        Input DataFrame.
    drop_if_all_null:
        Drop columns where all values are null/NA.
    drop_if_single_value:
        Drop columns where all non-null values are identical.
    known_unneeded:
        Explicit list of column names to drop (e.g. auto-generated index columns).
    """
    df = _ensure_dataframe_copy(df)
    cols_to_drop: set[str] = set()

    if known_unneeded:
        for col in known_unneeded:
            if col in df.columns:
                cols_to_drop.add(col)

    if drop_if_all_null:
        for col in df.columns:
            if df[col].isna().all():
                cols_to_drop.add(col)

    if drop_if_single_value:
        for col in df.columns:
            non_null = df[col].dropna()
            if not non_null.empty and non_null.nunique(dropna=True) == 1:
                cols_to_drop.add(col)

    if cols_to_drop:
        df = df.drop(columns=list(cols_to_drop))

    return df


def fix_inconsistent_values(
    df: DataFrame,
    *,
    categorical_rules: Optional[Mapping[str, Mapping[Any, Any]]] = None,
    boolean_like_columns: Optional[Sequence[str]] = None,
    na_like_values: Optional[Iterable[Any]] = None,
) -> DataFrame:
    """
    Handle common inconsistent value patterns.

    - Normalize NA-like values to pandas NA.
    - Normalize boolean-like text into True/False.
    - Apply simple category-level mappings when provided.
    """
    df = _ensure_dataframe_copy(df)

    # Normalize NA-like strings
    if na_like_values is None:
        na_like_values = [
            "n/a",
            "N/A",
            "na",
            "NA",
            "none",
            "None",
            "null",
            "Null",
            "-",
        ]

    string_cols = list(df.select_dtypes(include=["object", "string"]).columns)
    if string_cols:
        df[string_cols] = df[string_cols].replace(list(na_like_values), pd.NA)

    # Normalize booleans
    if boolean_like_columns is None:
        # By default, try to interpret all string columns as potentially boolean-like.
        boolean_like_columns = string_cols

    true_like = {"y", "yes", "true", "t", "1"}
    false_like = {"n", "no", "false", "f", "0"}

    def _to_bool_like(val: Any) -> Any:
        if pd.isna(val):
            return val
        if isinstance(val, bool):
            return val
        text = str(val).strip().lower()
        if text in true_like:
            return True
        if text in false_like:
            return False
        return val

    for col in boolean_like_columns:
        if col in df.columns:
            df[col] = df[col].map(_to_bool_like)

    # Apply categorical mappings
    if categorical_rules:
        for col, mapping in categorical_rules.items():
            if col in df.columns:
                df[col] = df[col].replace(mapping)

    return df


def normalize_text_casing(
    df: DataFrame,
    *,
    columns: Optional[Sequence[str]] = None,
    mode: str = "lower",
) -> DataFrame:
    """
    Normalize casing of text columns.

    Parameters
    ----------
    columns:
        Columns to normalize. If None, all object/string columns are used.
    mode:
        One of "lower", "upper", or "title".
    """
    df = _ensure_dataframe_copy(df)

    if columns is None:
        columns = list(df.select_dtypes(include=["object", "string"]).columns)

    def _normalize(val: Any) -> Any:
        if not isinstance(val, str):
            return val
        if mode == "lower":
            return val.lower()
        if mode == "upper":
            return val.upper()
        if mode == "title":
            return val.title()
        raise ValueError(f"Unsupported text casing mode: {mode!r}")

    for col in columns:
        if col in df.columns:
            df[col] = df[col].map(_normalize)

    return df


def prepare_for_transformation(
    df: DataFrame,
    *,
    index_col: Optional[Union[str, Sequence[str]]] = None,
    sort_by: Optional[Union[str, Sequence[str]]] = None,
    ensure_unique_index: bool = False,
    drop_index_col: bool = False,
) -> DataFrame:
    """
    Final preparation step before normalization/feature engineering.

    Parameters
    ----------
    index_col:
        Column name or list of names to use as index. If None, index is unchanged.
    sort_by:
        Column name or list of names to sort by. If None, no sorting is applied.
    ensure_unique_index:
        If True and an index is set, verify that it is unique and raise if not.
    drop_index_col:
        When setting index from a column, drop the source column if True.
    """
    df = _ensure_dataframe_copy(df)

    if index_col is not None:
        df = df.set_index(index_col, drop=drop_index_col)

    if ensure_unique_index and not df.index.is_unique:
        raise ValueError("Index is not unique after preparation.")

    if sort_by is not None:
        df = df.sort_values(by=sort_by)

    return df


def clean_dataframe(
    df: DataFrame,
    *,
    header_options: Optional[Mapping[str, Any]] = None,
    trim_options: Optional[Mapping[str, Any]] = None,
    drop_row_options: Optional[Mapping[str, Any]] = None,
    drop_col_options: Optional[Mapping[str, Any]] = None,
    inconsistent_options: Optional[Mapping[str, Any]] = None,
    casing_options: Optional[Mapping[str, Any]] = None,
    prep_options: Optional[Mapping[str, Any]] = None,
) -> DataFrame:
    """
    Run the full cleaning pipeline on a DataFrame.

    The default order is:
      1. standardize_headers
      2. trim_string_values
      3. normalize_empty_like_to_nan
      4. drop_fully_empty_rows
      5. drop_unnecessary_columns
      6. fix_inconsistent_values
      7. normalize_text_casing
      8. prepare_for_transformation
    """
    df_clean = _ensure_dataframe_copy(df)

    header_options = dict(header_options or {})
    trim_options = dict(trim_options or {})
    drop_row_options = dict(drop_row_options or {})
    drop_col_options = dict(drop_col_options or {})
    inconsistent_options = dict(inconsistent_options or {})
    casing_options = dict(casing_options or {})
    prep_options = dict(prep_options or {})

    # 1. Standardize headers
    df_clean = standardize_headers(df_clean, **header_options)

    # 2. Trim string values
    df_clean = trim_string_values(df_clean, **trim_options)

    # 3. Normalize empty-like values to NaN
    df_clean = normalize_empty_like_to_nan(df_clean)

    # 4. Drop fully empty rows
    df_clean = drop_fully_empty_rows(df_clean, **drop_row_options)

    # 5. Drop unnecessary columns
    df_clean = drop_unnecessary_columns(df_clean, **drop_col_options)

    # 6. Fix inconsistent values
    df_clean = fix_inconsistent_values(df_clean, **inconsistent_options)

    # 7. Normalize text casing
    df_clean = normalize_text_casing(df_clean, **casing_options)

    # 8. Prepare for transformation
    df_clean = prepare_for_transformation(df_clean, **prep_options)

    return df_clean


def load_and_clean_csv(
    path: Union[str, "pd.PathLike[str]"],
    *,
    read_csv_kwargs: Optional[Mapping[str, Any]] = None,
    **clean_kwargs: Any,
) -> DataFrame:
    """
    Convenience helper: load a CSV file and run the cleaning pipeline.

    Parameters
    ----------
    path:
        Path to the CSV file.
    read_csv_kwargs:
        Optional keyword arguments forwarded to pandas.read_csv.
    clean_kwargs:
        Keyword arguments forwarded to clean_dataframe.
    """
    read_csv_kwargs = dict(read_csv_kwargs or {})
    df = pd.read_csv(path, **read_csv_kwargs)
    return clean_dataframe(df, **clean_kwargs)

