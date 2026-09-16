# Waste Collection Survey and Dashboard

## Project Overview

This project is designed to help Sacramento State collect and analyze waste collection data.

The system will allow waste collection staff to scan a QR code on a bin, view information about that bin, record service data, and submit the information to a central database.

Managers will then be able to view dashboard information about collection activity, fullness, contamination, overflow, and service issues.

## System Architecture

The project uses two main sets of data.

### Bin Inventory

Stores information that normally does not change.

- Bin ID
- Building
- Location
- Waste stream
- Container type
- Container size

### Service Records

Stores information collected during each pickup.

- Bin ID
- Driver
- Date and time
- Fullness
- Contamination
- Contamination type
- Overflow
- Service completed
- Damaged bin
- Photo
- Comments

## Planned Workflow

QR Code
↓
Bin ID
↓
Look up Bin Inventory
↓
Display Bin Information
↓
Driver completes service form
↓
Save Service Record
↓
Update Dashboard

## Main Features

- QR code bin identification
- Mobile-friendly service form
- Bin inventory database
- Service record database
- Photo uploads
- Fullness tracking
- Contamination tracking
- Overflow tracking
- Service status tracking
- Waste collection dashboard

## Dashboard Metrics

Planned dashboard metrics include:

- Total pickups
- Average fullness
- Pickups by building
- Pickups by waste stream
- Contamination rate
- Overflow rate
- Missed or incomplete services
- Bins frequently collected below 50%
- Bins frequently at 75% or 100%
