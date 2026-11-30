# Senior Frontend Engineer - Take-Home Case Study

## Overview

We need to let users load a large CSV data set with potentially flawed and invalid data.
Then the user needs to be able to view the problems in the data and correct them, either via single cell edits or batch processing.

## Architecture Decisions

- Let users upload a CSV file with variable columns
  - This let's let user use different format of the data sets
- AG Grid for rendering the data set
  - Show the entire data set to the user, using virtualization
- Using a web worker for asynchronous parsing and validation
  - Keeps the work of the main thread and lets the user interact with the rest of the page
- Adding fixed validation rules for each column by name
  - Makes validation clear and transparent to the user
- Allow filtering for only rows with issues
  - Helps user keep an overview over the rows with problems
- User input to change single cells
  - Lets user edit cells directly to fix problematic data
- Highlight changed data with button to undo all
  - Gives the user the ability to quickly discern what was changed and undo it
- Add bulk fix for country codes to table header, with modal before applying fixes
  - Quick fixing recognized country codes with ability to review and undo changes

## UX Decisions

- Simple data grid with mostly default styles from AG Grid library
- simple controls above grid with functions to review and fix validations

## Trade-Offs

- Only one locale considered for country names for simplicity and consistency with interface
- Two-Character country codes considered as normalized, based on example data

## AI Involvement

- AI was used to implement libraries to render data grid and import CSV
- Also helped to research how data grid library usage
- AI was used in bulk fixing country codes
