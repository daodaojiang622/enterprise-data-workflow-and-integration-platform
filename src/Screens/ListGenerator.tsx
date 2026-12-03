import React, { useEffect, useState } from "react";
import {
    Alert,
    Box,
    Button,
    CircularProgress,
    Container,
    FormControl,
    Grid2,
    InputLabel,
    MenuItem,
    Paper,
    Select,
    Table,
    TableBody,
    TableCell,
    TableContainer,
    TableHead,
    TableRow,
    Typography,
} from "@mui/material";
import { boxStyle, buttonStyle } from '../Utils/Style';
import { CANCER_TYPES, REGIONS, errorMessage } from '../Utils/options';
import { useStore } from "../store";
import type { Donor } from '../Types/types';

interface ListGeneratorProps {
    selectedEventId: string | null;
}

const fullName = (donor: Donor) => [donor.first_name, donor.last_name].filter(Boolean).join(' ');

/** last_gift_request is a Unix timestamp in seconds; 0 or empty means never. */
export function formatLastInvited(seconds: Donor['last_gift_request']): string {
    const value = Number(seconds);
    if (!value) return 'N/A';
    return new Date(value * 1000).toLocaleDateString();
}

const CSV_HEADER = ["Name", "Region", "Email", "Phone", "Last Invited", "Donor"];

function donorCells(donor: Donor): string[] {
    return [
        fullName(donor),
        donor.city || '',
        donor.email_restrictions || "N/A",
        donor.contact_phone_type || "N/A",
        formatLastInvited(donor.last_gift_request),
        String(donor.total_donations ?? 0),
    ];
}

/** Quotes every cell so commas and quotes in names survive. */
export function toCsv(donors: Donor[]): string {
    const quote = (cell: string) => `"${cell.replace(/"/g, '""')}"`;
    return [CSV_HEADER, ...donors.map(donorCells)].map(row => row.map(quote).join(',')).join('\n');
}

const ListGenerator: React.FC<ListGeneratorProps> = ({ selectedEventId }) => {
    const { events, reloadEvents, generateList, fetchEventList } = useStore();
    const [eventId, setEventId] = useState<string>(selectedEventId ?? '');
    const [regions, setRegions] = useState<string[]>([]);
    const [cancerType, setCancerType] = useState('');
    const [donors, setDonors] = useState<Donor[] | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const event = events.find(e => e.id === eventId) ?? null;

    useEffect(() => {
        reloadEvents();
    }, [reloadEvents]);

    // Default the filters to the event's own criteria
    useEffect(() => {
        setRegions(event?.region ? [event.region] : []);
        setCancerType('');
    }, [event?.id, event?.region]);

    // Show the event's saved list, if it has one
    useEffect(() => {
        setDonors(null);
        setError(null);
        if (!eventId || !event?.hasGeneratedList) return;
        let cancelled = false;
        setLoading(true);
        fetchEventList(eventId)
            .then(list => { if (!cancelled) setDonors(list); })
            .catch(err => { if (!cancelled) setError(`Could not load the list: ${errorMessage(err)}`); })
            .finally(() => { if (!cancelled) setLoading(false); });
        return () => { cancelled = true; };
    }, [eventId, event?.hasGeneratedList, fetchEventList]);

    const handleGenerate = async () => {
        if (!eventId) return;
        setLoading(true);
        setError(null);
        try {
            const result = await generateList(eventId, {
                regions,
                cancerTypes: cancerType ? [cancerType] : [],
            });
            setDonors(result.donors);
        } catch (err) {
            setError(`Could not generate the list: ${errorMessage(err)}`);
        } finally {
            setLoading(false);
        }
    };

    const handleExportCSV = () => {
        if (!donors) return;
        const link = document.createElement("a");
        link.setAttribute("href", `data:text/csv;charset=utf-8,${encodeURIComponent(toCsv(donors))}`);
        link.setAttribute("download", `${event?.title || 'contacts'}_list.csv`);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <Box p={2}>
            <Container>
                <Grid2 container spacing={4}>
                    {/* Filters Section */}
                    <Grid2 size={{ xs: 12, sm: 4 }}>
                        <Typography variant="h4" gutterBottom>Filters</Typography>
                        <Paper sx={{ p: 2 }}>
                            <FormControl fullWidth margin="normal">
                                <InputLabel id="list-event">Event</InputLabel>
                                <Select
                                    labelId="list-event"
                                    label="Event"
                                    // Empty until the events have loaded, so MUI never sees an unknown option
                                    value={event ? eventId : ''}
                                    onChange={e => setEventId(e.target.value)}
                                >
                                    {events.map(e => <MenuItem key={e.id} value={e.id}>{e.title}</MenuItem>)}
                                </Select>
                            </FormControl>
                            <FormControl fullWidth margin="normal">
                                <InputLabel id="list-regions">Regions</InputLabel>
                                <Select
                                    labelId="list-regions"
                                    label="Regions"
                                    multiple
                                    value={regions}
                                    onChange={e => {
                                        const value = e.target.value;
                                        const selected = typeof value === 'string' ? value.split(',') : value;
                                        // "All" clears the region filter
                                        setRegions(selected.includes('') ? [] : selected);
                                    }}
                                    renderValue={selected => selected.length > 0 ? selected.join(", ") : 'All'}
                                    displayEmpty
                                >
                                    <MenuItem value="">All</MenuItem>
                                    {REGIONS.map(region => <MenuItem key={region} value={region}>{region}</MenuItem>)}
                                </Select>
                            </FormControl>
                            <FormControl fullWidth margin="normal">
                                <InputLabel id="list-cancer-type">Cancer Type</InputLabel>
                                <Select
                                    labelId="list-cancer-type"
                                    label="Cancer Type"
                                    value={cancerType}
                                    onChange={e => setCancerType(e.target.value)}
                                    displayEmpty
                                    renderValue={value => value || 'All'}
                                >
                                    <MenuItem value="">All</MenuItem>
                                    {CANCER_TYPES.map(type => <MenuItem key={type} value={type}>{type}</MenuItem>)}
                                </Select>
                            </FormControl>
                        </Paper>
                        <Button
                            variant="contained"
                            style={{ backgroundColor: "#36a0c8" }}
                            onClick={handleGenerate}
                            disabled={!eventId || loading}
                            fullWidth
                            sx={{ mt: 3 }}
                        >
                            {event?.hasGeneratedList ? 'Regenerate' : 'Generate'}
                        </Button>
                    </Grid2>

                    {/* Invite List Section */}
                    <Grid2 size={{ xs: 12, sm: 8 }}>
                        <Typography variant="h4" gutterBottom>
                            {event ? `Invite List for ${event.title}` : 'List Generator'}
                        </Typography>
                        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
                        <Paper sx={{ p: 2, minHeight: '405px', overflow: 'auto' }}>
                            {loading ? (
                                <Box display="flex" justifyContent="center" mt={4}>
                                    <CircularProgress aria-label="Loading list" />
                                </Box>
                            ) : !eventId ? (
                                <Typography color="textSecondary" sx={{ textAlign: 'center', mt: 4 }}>
                                    Choose an event to generate its invite list
                                </Typography>
                            ) : donors === null ? (
                                <Typography color="textSecondary" sx={{ textAlign: 'center', mt: 4 }}>
                                    No list generated yet. Set the filters and press Generate.
                                </Typography>
                            ) : donors.length === 0 ? (
                                <Typography color="textSecondary" sx={{ textAlign: 'center', mt: 4 }}>
                                    No contacts match these filters
                                </Typography>
                            ) : (
                                <>
                                    <Typography sx={{ mb: 1 }}>{donors.length} contacts</Typography>
                                    <TableContainer>
                                        <Table aria-label="Invite list">
                                            <TableHead>
                                                <TableRow>
                                                    {CSV_HEADER.map(h => <TableCell key={h}>{h}</TableCell>)}
                                                </TableRow>
                                            </TableHead>
                                            <TableBody>
                                                {donors.map(donor => (
                                                    <TableRow key={donor.donorId}>
                                                        {donorCells(donor).map((cell, i) => <TableCell key={i}>{cell}</TableCell>)}
                                                    </TableRow>
                                                ))}
                                            </TableBody>
                                        </Table>
                                    </TableContainer>
                                </>
                            )}
                        </Paper>
                        <Box sx={boxStyle}>
                            <Button
                                variant="contained"
                                sx={buttonStyle}
                                onClick={handleExportCSV}
                                disabled={!donors || donors.length === 0}
                            >
                                Export
                            </Button>
                        </Box>
                    </Grid2>
                </Grid2>
            </Container>
        </Box>
    );
};

export default ListGenerator;
