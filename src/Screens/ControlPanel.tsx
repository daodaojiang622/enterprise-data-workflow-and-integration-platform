import React, { useState } from 'react';
import { Box, Typography, Tabs, Tab } from '@mui/material';
import UserLogin from './UserLogin';
import Home from './Home';
import Event from './Event';
import Task from './Task';
import Profile from './Profile';
import ListGenerator from "./ListGenerator";

/**
 * The ControlPanel component is the main component that manages the state and logic
 * for displaying different tabs and their respective content.
 * 
 * @returns {JSX.Element} The JSX code to render the ControlPanel component.
 */
const ControlPanel: React.FC = () => {
    const [tabIndex, setTabIndex] = useState<number>(0);
    const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false); // Change to false when submitting!!!
    const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null); 
    const [selectedEventId, setSelectedEventId] = useState<string | null>(null);
    const [username, setUsername] = useState<string>('');

    /**
     * Handles the change of the selected tab.
     * 
     * @param {React.SyntheticEvent} _event - The change event from the tab component.
     * @param {number} newValue - The index of the newly selected tab.
     */
    const handleTabChange = (_event: React.SyntheticEvent, newValue: number) => {
        setTabIndex(newValue);
    };

    const navigateToLogin = () => {
        setTabIndex(5); // Assuming the login/logout tab is at index 5
    };

    const navigateToTask = (taskId: string) => {
        setSelectedTaskId(taskId); // Set the selected task ID
        setTabIndex(3); // Navigate to the Task tab (assuming Task is at index 2)
        console.log('Navigating to task:', taskId);
    };

    const navigateToEvent = (eventId: string) => {
        setSelectedEventId(eventId); // Set the selected task ID
        setTabIndex(1); // Navigate to the Task tab (assuming Task is at index 2)
        console.log('Navigating to event:', eventId);
    };

    const navigateToListGenerator = (eventId: string) => {
        setSelectedEventId(eventId); // Set the selected task ID
        setTabIndex(2); // Navigate to the Task tab (assuming Task is at index 2)
        console.log('Navigating to list generator for event:', eventId);
    }

    return (
        <Box p={2} position="absolute" top={0} left={0} mt={2} width="100%">

            {/* Tabs component to switch between different views */}
            {isLoggedIn? (
                <Tabs 
                value={tabIndex} 
                onChange={handleTabChange} 
                aria-label="Event Panel Tabs"
                TabIndicatorProps={{
                    style: {
                        backgroundColor: '#905aa7'
                    }
                }}
            >
                <Tab label="Home" style={StyleSheet.tab} />
                <Tab label="Events" style={StyleSheet.tab} />
                <Tab label={'List Generator'} style={StyleSheet.tab} />
                <Tab label="Tasks" style={StyleSheet.tab} />
                <Tab label="My Profile" style={StyleSheet.tab} />
            </Tabs>
            ) : (
                <Box p={2} position="absolute" top={100} left={0} mt={2} width="100%">
                    <Typography 
                        variant="h4" 
                        gutterBottom 
                        align="center" 
                        sx={{ color: "#905aa7", padding: '8px' }}
                    >
                        Please Log In to Continue
                    </Typography>
                    <Box mt={4}>
                        <UserLogin
                            isLoggedIn={isLoggedIn}
                            logout={() => {
                                setIsLoggedIn(false);
                            }}
                            login={username => {
                                setUsername(username);
                            setIsLoggedIn(true);
                        }} />
                    </Box>
                </Box>
            )}

            {/* Render the content based on the selected tab */}
            {isLoggedIn && tabIndex === 0 && (
                <Box mt={4}>
                    <Home navigateToLogin={navigateToLogin} navigateToTask={navigateToTask} navigateToEvent={navigateToEvent}/>
                </Box>
            )}

            {isLoggedIn && tabIndex === 1 && (
                <Box mt={4}>
                    <Event
                        selectedEventId={selectedEventId}
                        navigateToListGenerator={navigateToListGenerator}/>
                </Box>
            )}

            {isLoggedIn && tabIndex === 2 && (
                <Box mt={4}>
                    <ListGenerator selectedEventId={selectedEventId} />
                </Box>
            )}

            {isLoggedIn && tabIndex === 3 && (
                <Box mt={4}>
                    <Task selectedTaskId={selectedTaskId}/>
                </Box>
            )}

            {isLoggedIn && tabIndex === 4 && (
                <Box mt={4}>
                    <Profile username={username} logout={() => {
                        setIsLoggedIn(false);
                        setUsername('')
                    }}/>
                </Box>
            )}


        </Box>
    )
}

const StyleSheet = {
    tab: {
        color: '#36a0c8',
        fontWeight: 'bold'
    }
}

// Export the ControlPanel component as the default export of this module
export default ControlPanel;