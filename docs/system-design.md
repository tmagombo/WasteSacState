# System Design

## Bin Inventory

Each physical waste bin has one unique Bin ID.

Example:

BIN001

The Bin ID is connected to permanent information such as:

- Building
- Location
- Waste stream
- Container type
- Container size

## QR Code

Each bin will have a QR code.

The QR code will identify the Bin ID.

Example:

BIN001

When the QR code is scanned, the system uses the Bin ID to find the correct bin information.

## Service Records

Every time a driver services a bin, a new service record is created.

One bin can have many service records.

Example:

BIN001
- Service Record 1
- Service Record 2
- Service Record 3

This creates a one-to-many relationship:

Bin Inventory

1 Bin

↓

Many Service Records

## Dashboard

The dashboard will analyze Service Records.

The Bin ID allows service data to also be grouped by:

- Building
- Location
- Waste stream
- Container size
